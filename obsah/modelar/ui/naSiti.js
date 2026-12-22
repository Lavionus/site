/* Modelář 3D – panely Úkos stěn a Odlehčit vnitřek (Úpravy → …); výpočet jadro/naSiti.js.
   Úkos: buď všechny svislé stěny, nebo vybrané kliknutím (paprsek jde na těleso bez úkosu, takže vybrat jde i při
   změně hotového úkosu). Obojí: výsledek se dopočítává na pozadí a ve scéně se ukazuje jako náhled, Použít = jeden
   krok historie; hotová úprava jde změnit z inspektoru i z postupu stavby. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const V3 = THREE.Vector3;
  const NAZEV = { ukos: 'Úkos stěn', vypln: 'Odlehčit vnitřek' };

  M.vytvorNaSiti = function (S) {
    const oknoU = document.createElement('dialog'), oknoV = document.createElement('dialog');
    for (const [o, id, n] of [[oknoU, 'oknoUkos', 'ukosNadpis'], [oknoV, 'oknoVypln', 'vyplnNadpis']]) { o.id = id; o.className = 'okno vedle'; o.setAttribute('aria-labelledby', n); }
    oknoU.innerHTML = `<h2 id="ukosNadpis">⏢ Úkos stěn</h2>
      <fieldset><legend>Které stěny</legend>
        <label><input type="radio" name="ukosKde" value="vse" checked> Všechny svislé</label>
        <label><input type="radio" name="ukosKde" value="vyber"> Vybrané (klikni na ně)</label>
      </fieldset>
      <div class="radek"><label for="ukosUhel">Úhel</label><input id="ukosUhel" value="3" inputmode="decimal" aria-describedby="ukosInfo"> °</div>
      <fieldset><legend>Rozměr zůstane</legend>
        <label><input type="radio" name="ukosStoji" value="spodek" checked> dole (nahoru se zužuje)</label>
        <label><input type="radio" name="ukosStoji" value="vrsek"> nahoře (dolů se zužuje)</label>
      </fieldset>
      <label class="zaskrt"><input type="checkbox" id="ukosNahled" checked> Ukázat náhled ve scéně</label>
      <p class="poznamka" id="ukosInfo" aria-live="polite"></p>
      <p class="poznamka">Pro formy a odlitky stačí 1–3°. Otvory se směrem k užšímu konci tělesa rozšiřují.</p>
      <div class="tlacitka"><button type="button" class="tl" id="ukosZrusit">Zrušit</button><button type="button" class="tl hlavni-tl" id="ukosOk">Použít</button></div>`;
    oknoV.innerHTML = `<h2 id="vyplnNadpis">⬡ Odlehčit vnitřek</h2>
      <div class="radek"><label for="vyplnVzor">Vzor</label><select id="vyplnVzor">${Object.entries(M.VZORY_VYPLNE).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
      <div class="radek"><label for="vyplnBunka">Velikost buňky</label><input id="vyplnBunka" value="8" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyplnStena">Stěna mezi buňkami</label><input id="vyplnStena" value="1,2" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyplnPlast">Plný plášť</label><input id="vyplnPlast" value="1,6" inputmode="decimal"> mm</div>
      <div class="radek"><label for="vyplnOtevrit">Vzor vidět</label><select id="vyplnOtevrit"><option value="nic">nikde (uzavřené)</option><option value="nahore">nahoře</option><option value="dole">dole</option><option value="oboje">nahoře i dole</option></select></div>
      <label class="zaskrt"><input type="checkbox" id="vyplnNahled"> Ukázat náhled ve scéně</label>
      <p class="poznamka" id="vyplnInfo" aria-live="polite"></p>
      <p class="poznamka">Skutečná geometrie v STL – ve sliceru nastav výplň 100 %. Dovnitř nahlédneš přes Dílna → Řez pohledem.</p>
      <div class="tlacitka"><button type="button" class="tl" id="vyplnZrusit">Zrušit</button><button type="button" class="tl hlavni-tl" id="vyplnOk">Použít</button></div>`;
    document.body.append(oknoU, oknoV);

    let ed = null;            // {typ, id, uzel, upravuje, plochy, verze, vysledek, ram: {klic, R, poz, idx, mesh}, odklad}
    let vrstva = null;        // zvýrazněné stěny
    const mat = new THREE.MeshBasicMaterial({ color: 0xf39c12, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const volba = jmeno => oknoU.querySelector(`input[name="${jmeno}"]:checked`).value;
    const okno = () => ed.typ === 'ukos' ? oknoU : oknoV;
    const info = (text, lze) => { $(ed.typ + 'Info').textContent = text; $(ed.typ + 'Ok').disabled = !lze; };
    const cislo = (id, popis, min, max) => {
      const v = M.prectiCislo($(id).value);
      if (!isFinite(v)) throw new Error(`${popis}: zadej číslo`);
      if (v < min || v > max) throw new Error(`${popis}: ${M.mm(min)} až ${M.mm(max)}`);
      return v;
    };
    function zPanelu() {
      if (ed.typ === 'ukos') return { typ: 'ukos', uhel: cislo('ukosUhel', 'Úhel', 0.1, 60), stoji: volba('ukosStoji'), plochy: volba('ukosKde') === 'vse' ? [] : ed.plochy };
      const bunka = cislo('vyplnBunka', 'Velikost buňky', 1, 200), stena = cislo('vyplnStena', 'Stěna mezi buňkami', 0.2, 100);
      if (stena > 0.9 * bunka) throw new Error('stěna musí být tenčí než buňka');
      return { typ: 'vypln', vzor: $('vyplnVzor').value, bunka, stena, plast: cislo('vyplnPlast', 'Plný plášť', 0, 100), otevrit: $('vyplnOtevrit').value };
    }
    /** Hotová úprava, kterou panel mění (úkos i pod odlehčením), nebo null. */
    const hotova = (u, typ) => typ === 'ukos' ? M.ukosUzlu(u) : u && u.druh === 'skupina' && u.sitUprava && u.sitUprava.typ === typ ? u.sitUprava : null;
    const postav = (u, s) => ed.upravuje && ed.typ === 'ukos' ? M.sUkosem(u, M.normalizujSitUpravu(s)) : ed.upravuje ? M.normalizujUzel(Object.assign({}, u, { sitUprava: M.normalizujSitUpravu(s) })) : M.obalSitUpravou(u, M.normalizujSitUpravu(s));
    /** Těleso, na které se úprava počítá (stejné souřadnice jako výsledek). */
    const ramUzlu = u => ed.typ === 'ukos' ? M.ramUkosu(u) : M.bezUpravy(M.bezSitUpravy(postav(u, { typ: 'vypln' })));

    async function nactiRam(u) {
      const ram = ramUzlu(u), klic = M.klicGeometrie(ram);
      if (ed.ram && ed.ram.klic === klic) { ed.ram.uzel = ram; return ed.ram; }
      const e = ed, r = await M.sitSkupiny(ram);
      const s = M.svarSit(r.poz, r.idx, 1e-5), objem = Math.abs(M.objemSite(s));
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(s.poz, 3));
      geom.setIndex(new THREE.BufferAttribute(s.idx instanceof Uint32Array ? s.idx : new Uint32Array(s.idx), 1));
      const x = { klic, uzel: ram, poz: s.poz, idx: s.idx, objem, R: e.typ === 'ukos' ? M.rovinnePlochySite(s.poz, s.idx, 3) : null, mesh: new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })) };
      if (e.ram) e.ram.mesh.geometry.dispose();
      e.ram = x;
      return x;
    }
    function zhasni() { if (vrstva) { S.scena.remove(vrstva); vrstva.geometry.dispose(); vrstva = null; M.prekresli(); } }
    function rozsvit() {
      zhasni();
      if (!ed || ed.typ !== 'ukos' || !ed.ram || (volba('ukosKde') === 'vyber' && !ed.plochy.length)) return;
      const { poz, idx, R, uzel } = ed.ram, vyb = M.plochyUkosu(poz, idx, 3, R, volba('ukosKde') === 'vse' ? [] : ed.plochy, true), out = [];
      for (const i of vyb) for (const f of R.plochy[i].troj) for (let j = 0; j < 3; j++) { const v = idx[f * 3 + j] * 3; out.push(poz[v], poz[v + 1], poz[v + 2]); }
      if (!out.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
      g.applyMatrix4(M.maticeUzlu(uzel));
      vrstva = new THREE.Mesh(g, mat);
      vrstva.renderOrder = 6; vrstva.userData.prekryv = true;
      S.scena.add(vrstva);
      M.prekresli();
    }
    const duch = () => S.telesa.ukazDuchy('naSiti', ed && ed.vysledek && $(ed.typ + 'Nahled').checked ? [ed.vysledek.novy] : [], 'nahled');

    async function prepocitej() {
      if (!ed) return;
      clearTimeout(ed.odklad);
      const e = ed, verze = ++e.verze, plati = () => ed === e && verze === e.verze;
      e.vysledek = null;
      const v = M.vybraneVolne(), u = v.length === 1 ? v[0] : null;
      if (!u) { zhasni(); duch(); info('Vyber jedno (nezamčené) těleso.', false); return; }
      if (u.id !== e.id) { e.id = u.id; const x = hotova(u, e.typ); e.upravuje = !!x; e.plochy = x && x.plochy ? x.plochy.slice() : []; }
      e.uzel = u;
      let s;
      try { s = zPanelu(); } catch (ch) { duch(); info('⚠ ' + ch.message, false); return; }
      info('⏳ Počítám…', false);
      try {
        const ram = await nactiRam(u);
        if (!plati()) return;
        rozsvit();
        if (e.typ === 'ukos' && volba('ukosKde') === 'vyber' && !e.plochy.length) { duch(); info('Klikni na stěny, které se mají naklonit. Oblá stěna (válec, zaoblený roh) se vybere celá.', false); return; }
        const novy = postav(u, s), vys = await M.sitSkupiny(M.bezUpravy(novy));
        if (!plati()) return;
        // přesná úprava (zaoblení…) nad změněným tělesem se musí taky povést
        if (novy.occt) { await M.occtOver(novy); if (!plati()) return; }
        const V1 = Math.abs(M.objemSite(vys));
        e.vysledek = { novy, uzel: u, s: JSON.stringify(s) };
        if (e.typ === 'ukos') {
          const h = u.rozmer[2] ? ram.uzel.zaklad[2] : 0;
          info(`Na výšce ${M.mm(h, 1)} mm se stěna posune o ${M.mm(h * Math.tan(s.uhel * Math.PI / 180), 2)} mm · objem −${M.mm((1 - V1 / ram.objem) * 100, 1)} %`, true);
        } else info(`Objem ${M.mm(ram.objem / 1000, 1)} → ${M.mm(V1 / 1000, 1)} cm³ · úspora ${M.mm((1 - V1 / ram.objem) * 100, 0)} %`, true);
        duch();
      } catch (ch) { if (plati()) { duch(); info('⚠ ' + String(ch.message || ch), false); } }
    }
    const odloz = () => { if (ed) { clearTimeout(ed.odklad); ed.verze++; ed.odklad = setTimeout(prepocitej, 350); } };

    function zavri() {
      if (!ed) return;
      const e = ed;
      clearTimeout(e.odklad);
      ed = null;
      zhasni();
      S.telesa.ukazDuchy('naSiti', []);
      if (e.ram) { e.ram.mesh.geometry.dispose(); e.ram.mesh.material.dispose(); }
      const o = e.typ === 'ukos' ? oknoU : oknoV;
      if (o.open) o.close();
      if (M.app.rezim === 'ukosPlochy') M.nastavRezim(null);
    }
    async function pouzij() {
      if (!ed) return;
      let s;
      try { s = JSON.stringify(zPanelu()); } catch (e) { info('⚠ ' + e.message, false); return; }
      if (!ed.vysledek || ed.vysledek.s !== s) await prepocitej();
      const r = ed && ed.vysledek;
      if (!r) return;
      if (M.najdiUzel(M.app.dok, r.uzel.id) !== r.uzel) { prepocitej(); return; }
      const typ = ed.typ;
      zavri();
      M.zmenDokument(Object.assign({}, M.app.dok, { uzly: M.app.dok.uzly.map(x => x.id === r.uzel.id ? r.novy : x) }), NAZEV[typ]);
      M.nastavVyber([r.uzel.id]);
    }

    function otevri(typ) {
      const v = M.vybraneVolne();
      if (v.length !== 1) { Dialog.chyba('Vyber jedno (nezamčené) těleso.'); return; }
      const u = v[0], s = hotova(u, typ);
      M.otevriPanel(typ === 'ukos' ? oknoU : oknoV);
      zavri();
      ed = { typ, id: u.id, upravuje: !!s, plochy: s && s.plochy ? s.plochy.slice() : [], verze: 0 };
      if (typ === 'ukos') {
        if (s) { $('ukosUhel').value = M.mm(s.uhel, 3); oknoU.querySelector(`input[name="ukosStoji"][value="${s.stoji}"]`).checked = true; }
        oknoU.querySelector(`input[name="ukosKde"][value="${s && s.plochy.length ? 'vyber' : 'vse'}"]`).checked = true;
        if (s && s.plochy.length) M.nastavRezim('ukosPlochy'); else if (M.app.rezim) M.nastavRezim(null);
      } else {
        if (M.app.rezim) M.nastavRezim(null);
        if (s) { $('vyplnVzor').value = s.vzor; $('vyplnOtevrit').value = s.otevrit; for (const k of ['bunka', 'stena', 'plast']) $('vypln' + k[0].toUpperCase() + k.slice(1)).value = M.mm(s[k], 3); }
      }
      if (!okno().open) okno().show();
      const pole = $(typ === 'ukos' ? 'ukosUhel' : 'vyplnBunka');
      pole.focus(); pole.select();
      prepocitej();
    }
    M.otevriUkos = () => otevri('ukos');
    M.otevriVypln = () => otevri('vypln');

    /** Klik v režimu výběru stěn (z vyber.js): paprskem do tělesa bez úkosu. */
    M.klikUkos = function (zasah, px, py) {
      if (!ed || !ed.ram) return;
      const { mesh, uzel, R, poz, idx } = ed.ram;
      mesh.matrixWorld.copy(M.maticeUzlu(uzel));
      const ray = new THREE.Raycaster();
      ray.ray.copy(S.kamera.paprsek(px, py));
      const z = ray.intersectObject(mesh, false)[0];
      if (!z) { info('Klikni na stěnu vybraného tělesa.', !!ed.vysledek); return; }
      const i = R.ktera[z.faceIndex], pl = R.plochy[i];
      if (Math.abs(pl.n[2]) > 0.5) { info('⚠ Tahle plocha není stěna – naklonit jde jen svislé a skoro svislé.', !!ed.vysledek); return; }
      const jina = ed.plochy.filter(h => !M.plochyUkosu(poz, idx, 3, R, [h], true).has(i));
      if (jina.length < ed.plochy.length) ed.plochy = jina;
      else { const b = z.point.clone().applyMatrix4(mesh.matrixWorld.clone().invert()); ed.plochy = ed.plochy.concat({ stred: b.toArray(), normala: pl.n.slice() }); }
      rozsvit(); prepocitej();
    };
    M.naSitiStav = () => ed && { typ: ed.typ, id: ed.id, upravuje: ed.upravuje, plochy: ed.plochy.length, hotovo: !!ed.vysledek, zvyrazneno: vrstva ? vrstva.geometry.getAttribute('position').count / 3 : 0 };

    oknoU.querySelectorAll('input[name="ukosKde"]').forEach(r => r.addEventListener('change', () => { M.nastavRezim(volba('ukosKde') === 'vyber' ? 'ukosPlochy' : null); prepocitej(); }));
    oknoU.querySelectorAll('input[name="ukosStoji"]').forEach(r => r.addEventListener('change', prepocitej));
    for (const i of ['vyplnVzor', 'vyplnOtevrit']) $(i).addEventListener('change', prepocitej);
    for (const i of ['ukosUhel', 'vyplnBunka', 'vyplnStena', 'vyplnPlast']) {
      $(i).addEventListener('input', odloz);
      $(i).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pouzij(); } });
    }
    for (const t of ['ukos', 'vypln']) { $(t + 'Nahled').addEventListener('change', duch); $(t + 'Ok').onclick = pouzij; $(t + 'Zrusit').onclick = zavri; }
    for (const o of [oknoU, oknoV]) {
      o.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
      o.addEventListener('close', () => { if (ed && (ed.typ === 'ukos' ? oknoU : oknoV) === o) zavri(); });
    }
    // Esc v režimu klikání nebo jiný nástroj: výběr stěn končí i s panelem
    M.na('rezim', r => { if (ed && r !== 'ukosPlochy' && (r || (ed.typ === 'ukos' && volba('ukosKde') === 'vyber'))) zavri(); });
    M.na('vyber', () => { if (ed) odloz(); });
    M.na('dokument', e => { if (ed && !(e && e.docasne) && M.najdiUzel(M.app.dok, ed.id) !== ed.uzel) odloz(); });
  };
})(MDL);
