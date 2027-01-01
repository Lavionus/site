/* Modelář 3D – okna úprav: Pole, Rozdělit rovinou, Vzor děr na ploše, Ovinout SVG kolem válce.
   Pole i rozdělení ukazují živý náhled (pole jako „úprava“ – Zrušit vrátí stav,
   rozdělení průsvitnou rovinou ve scéně). Vzor děr: režim klikání na plochu,
   pak okno s 2D náhledem a počtem děr. Obalení SVG: vybraný válec + soubor SVG. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const cti = id => M.prectiCislo($(id).value);
  const vybrano = (okno, jmeno) => okno.querySelector(`input[name=${jmeno}]:checked`).value;

  /** SVG náhled 2D obrysů (pole kontur) do prvku. */
  function nahled2D(el, skupiny) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const g of skupiny) for (const k of g.kontury) for (const [x, y] of k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (!isFinite(x0)) { el.innerHTML = ''; return; }
    const o = Math.max(x1 - x0, y1 - y0) * 0.05 + 0.1;
    el.innerHTML = `<svg viewBox="${x0 - o} ${-y1 - o} ${x1 - x0 + 2 * o} ${y1 - y0 + 2 * o}">${skupiny.map(g =>
      `<path class="${g.trida}" fill-rule="evenodd" d="${g.kontury.map(k => 'M' + k.map(p => `${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`).join('L') + 'Z').join('')}"/>`).join('')}</svg>`;
  }

  M.vytvorUpravy = function (S) {
    // ------------------------------------------------------------ pole
    const oknoPole = $('oknoPole');
    let pole = null, caraKrivky = null;
    /** Číslo z pole dialogu – smí obsahovat proměnné projektu. */
    const ctiP = id => M.prectiCislo($(id).value, M.hodnotyPromennych ? M.hodnotyPromennych(M.app.dok) : null);
    /** Oranžová čára křivky ve scéně (použitý úsek po odstupu a omezení od–do). */
    function ukazKrivku(body) {
      if (caraKrivky) { S.scena.remove(caraKrivky); caraKrivky.geometry.dispose(); caraKrivky = null; }
      if (body && body.length > 1) {
        const g = new THREE.BufferGeometry().setFromPoints(body);
        caraKrivky = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff8c1a, depthTest: false, transparent: true }));
        caraKrivky.renderOrder = 7;
        caraKrivky.userData.prekryv = true;
        S.scena.add(caraKrivky);
      }
      M.prekresli();
    }
    /** Křivka podle zvoleného zdroje: {cesta, rovina} nebo null. */
    function krivkaZeZdroje() {
      if (vybrano(oknoPole, 'poleZdroj') === 'plocha') return pole.plocha;
      const skica = M.najdiUzel(pole.zaklad, $('poleSkica').value);
      if (!skica) return null;
      const q = M.quatUzlu(skica), osa = x => new THREE.Vector3(...x).applyQuaternion(q).toArray();
      const cesta = M.drahaZeSkici(skica);
      return cesta.length ? { cesta, rovina: { bod: cesta[0], u: osa([1, 0, 0]), v: osa([0, 1, 0]), normala: osa([0, 0, 1]) } } : null;
    }
    function parametryPole() {
      const typ = vybrano(oknoPole, 'poleTyp');
      if (typ === 'krivka') {
        const k = krivkaZeZdroje();
        if (!k) return { typ, chyba: vybrano(oknoPole, 'poleZdroj') === 'plocha' ? '👆 Klikni na „Vybrat okraj na tělese…“ a pak na rovnou plochu.' : '⚠ V projektu není žádná skica – nakresli křivku (Tvary → Skica, „Ponechat jako skicu“), nebo vezmi okraj plochy.' };
        const roztec = vybrano(oknoPole, 'poleRozmisteni') === 'roztec';
        return { typ, cesta: k.cesta, rovina: k.rovina, otevrena: $('poleOtevrena').checked, natacet: $('poleNatacet').checked, naZacatek: $('poleNaZacatek').checked,
          pocet: M.omez(Math.round(ctiP('polePocet')) || 2, 1, 360), rozestup: roztec ? Math.max(0.1, ctiP('poleRoztec') || 10) : 0,
          odsazeni: ctiP('poleOdsazeni') || 0, od: M.omez((ctiP('poleOd') || 0) / 100, 0, 1), do: M.omez((isFinite(ctiP('poleDo')) ? ctiP('poleDo') : 100) / 100, 0, 1),
          zdroj: vybrano(oknoPole, 'poleZdroj'), skica: $('poleSkica').value };
      }
      return typ === 'linearni'
        ? { typ, pocet: [ctiP('poleNx'), ctiP('poleNy'), ctiP('poleNz')].map(n => M.omez(Math.round(n) || 1, 1, 100)), rozestup: [ctiP('poleDx'), ctiP('poleDy'), ctiP('poleDz')].map(x => x || 0) }
        : { typ, pocet: M.omez(Math.round(ctiP('polePocet')) || 2, 1, 360), uhel: M.omez(isFinite(ctiP('poleUhel')) && ctiP('poleUhel') !== 0 ? ctiP('poleUhel') : 360, -3600, 3600),
            uhelKrok: M.omez(isFinite(ctiP('poleUhelKrok')) && ctiP('poleUhelKrok') !== 0 ? ctiP('poleUhelKrok') : 30, -360, 360),
            stoupaniKrok: ctiP('poleStoupani') || 0, polomerKrok: ctiP('polePolomer') || 0, stred: [ctiP('poleSx') || 0, ctiP('poleSy') || 0], natacet: $('poleNatacet').checked };
    }
    function bezNahledu(text) {
      pole.kopie = []; pole.v = null;
      M.zmenDokument(pole.zaklad, '', { docasne: true });
      $('poleInfo').textContent = text;
      $('poleOk').disabled = true;
    }
    function aktualizujPole() {
      const typ = vybrano(oknoPole, 'poleTyp');
      oknoPole.querySelectorAll('[data-typ]').forEach(el => { el.hidden = !el.dataset.typ.split(' ').includes(typ); });
      const zdroj = vybrano(oknoPole, 'poleZdroj'), roztec = vybrano(oknoPole, 'poleRozmisteni') === 'roztec';
      oknoPole.querySelectorAll('[data-zdroj]').forEach(el => { el.hidden = el.dataset.zdroj !== zdroj; });
      oknoPole.querySelectorAll('[data-rozm]').forEach(el => { el.hidden = typ !== 'krivka' || !roztec; });
      $('polePocetRadek').hidden = typ === 'krivka' && roztec;
      const v = parametryPole();
      if (v.chyba) { ukazKrivku(null); bezNahledu(v.chyba); return; }
      const kr = typ === 'krivka' ? M.bodyKrivkyPole(v) : null;
      if (kr) ukazKrivku(kr.cara);
      else ukazKrivku(null);
      if (kr && !kr.body.length) { bezNahledu('⚠ Na křivce nezbylo místo (odstup je větší než plocha, nebo úsek od–do je prázdný).'); return; }
      const kusu = typ === 'linearni' ? v.pocet[0] * v.pocet[1] * v.pocet[2] : kr ? kr.body.length : v.pocet;
      if (kusu * pole.ids.length > 2000) { bezNahledu('⚠ Víc než 2000 kopií – zmenši počet (nebo zvětši rozteč).'); return; }
      $('poleOk').disabled = false;
      const r = M.poleUzlu(pole.zaklad, pole.ids, v);
      pole.kopie = r.kopie; pole.v = v;
      M.zmenDokument(r.dok, '', { docasne: true });
      const omezeno = typ === 'linearni' ? [ctiP('poleNx'), ctiP('poleNy'), ctiP('poleNz')].some(n => n > 100) : typ !== 'krivka' && ctiP('polePocet') > 360;
      $('poleInfo').textContent = `${M.pocet(r.kopie.length, 'kopie', 'kopie', 'kopií')} (celkem ${M.pocet(kusu, 'prvek', 'prvky', 'prvků')} pole)`
        + (kr ? ` · křivka ${M.mm(kr.delka, 1)} mm, rozteč ${M.mm(kr.roztec, 2)} mm` : '')
        + (omezeno ? (typ === 'linearni' ? ' – nejvýš 100 v jedné ose' : ' – nejvýš 360 kusů') : '');
    }
    /** Okraj rovné plochy pod kliknutím: obrys (vnější nebo otvoru) nejbližší místu kliknutí, ve světě. */
    function okrajPlochy(zasah) {
      const u = M.najdiUzel(M.app.dok, zasah.id);
      const sit = u && S.telesa.svetovaSit(u.id);
      if (!sit || zasah.trojuhelnik == null) return null;
      let p;
      try { p = M.oblastPlochy(sit, zasah.trojuhelnik); } catch (e) { return null; }
      if (!p.oblast.length) return null;
      const U = new THREE.Vector3(...p.u), Vv = new THREE.Vector3(...p.v), B = new THREE.Vector3(...p.bod);
      const d = zasah.bod.clone().sub(B), k = [d.dot(U), d.dot(Vv)];
      // vzdálenost bodu od obrysu (nejbližší úsek)
      const vzd = obr => {
        let m = Infinity;
        for (let i = 0; i < obr.length; i++) {
          const a = obr[i], b = obr[(i + 1) % obr.length], ab = [b[0] - a[0], b[1] - a[1]], l2 = ab[0] * ab[0] + ab[1] * ab[1] || 1e-12;
          const t = M.omez(((k[0] - a[0]) * ab[0] + (k[1] - a[1]) * ab[1]) / l2, 0, 1);
          m = Math.min(m, Math.hypot(a[0] + t * ab[0] - k[0], a[1] + t * ab[1] - k[1]));
        }
        return m;
      };
      let obr = p.oblast[0];
      for (const o of p.oblast) if (vzd(o) < vzd(obr)) obr = o;
      const dira = obr !== p.oblast[0];
      const cesta = obr.map(([x, y]) => B.clone().addScaledVector(U, x).addScaledVector(Vv, y).toArray().map(c => Math.round(c * 1e6) / 1e6));
      // otvor obíhat stejným směrem jako vnější obrys (kladný odstup = dál od materiálu… u otvoru ven z díry)
      return { cesta, rovina: { bod: p.bod, u: p.u, v: p.v, normala: p.normala }, dira, teleso: u.nazev };
    }
    let vybiraPlochu = false;
    $('poleVybratPlochu').onclick = () => {
      if (!pole) return;
      vybiraPlochu = true;
      ukazKrivku(null);
      M.zmenDokument(pole.zaklad, '', { docasne: true });
      oknoPole.close();
      M.nastavRezim('poleKrivka');
    };
    M.klikPoleKrivka = function (zasah) {
      if (!zasah) return;
      const k = okrajPlochy(zasah);
      if (!k) { Dialog.info('Tahle plocha není rovná – klikni na rovnou stěnu (víko, příruba, deska).'); return; }
      pole.plocha = k;
      $('polePlochaInfo').textContent = `✓ ${k.dira ? 'Okraj otvoru' : 'Vnější okraj'} plochy tělesa „${k.teleso}“ (${k.cesta.length} bodů). Jiný okraj: klikni na tlačítko znovu.`;
      vybiraPlochu = false;
      M.nastavRezim(null);
      oknoPole.showModal();
      aktualizujPole();
    };
    // Esc nebo jiný nástroj během výběru plochy: zpátky do okna
    M.na('rezim', r => { if (vybiraPlochu && r !== 'poleKrivka' && pole) { vybiraPlochu = false; oknoPole.showModal(); aktualizujPole(); } });

    /** Hodnoty dialogu z uložených parametrů pole (Upravit pole). */
    function vyplnPole(v) {
      const nastav = (id, x) => { if (x != null && isFinite(x)) $(id).value = M.mm(x, 4); };
      oknoPole.querySelector(`input[name=poleTyp][value=${v.typ}]`).checked = true;
      if (v.typ === 'linearni') { ['poleNx', 'poleNy', 'poleNz'].forEach((id, i) => nastav(id, v.pocet[i])); ['poleDx', 'poleDy', 'poleDz'].forEach((id, i) => nastav(id, v.rozestup[i])); return; }
      nastav('polePocet', v.pocet);
      if (v.natacet != null) $('poleNatacet').checked = v.natacet !== false;
      if (v.typ === 'kruhove') nastav('poleUhel', v.uhel);
      if (v.typ === 'spiralove') { nastav('poleUhelKrok', v.uhelKrok); nastav('poleStoupani', v.stoupaniKrok); nastav('polePolomer', v.polomerKrok); }
      if (v.typ === 'kruhove' || v.typ === 'spiralove') { nastav('poleSx', v.stred[0]); nastav('poleSy', v.stred[1]); }
      if (v.typ === 'krivka') {
        const zeSkici = v.zdroj === 'skica' && M.najdiUzel(M.app.dok, v.skica);
        oknoPole.querySelector(`input[name=poleZdroj][value=${zeSkici ? 'skica' : 'plocha'}]`).checked = true;
        if (zeSkici) $('poleSkica').value = v.skica;
        else { pole.plocha = { cesta: v.cesta, rovina: v.rovina }; $('polePlochaInfo').textContent = '✓ Okraj plochy z původního pole. Jiný okraj: klikni na tlačítko.'; }
        oknoPole.querySelector(`input[name=poleRozmisteni][value=${v.rozestup > 0 ? 'roztec' : 'pocet'}]`).checked = true;
        if (v.rozestup > 0) nastav('poleRoztec', v.rozestup);
        nastav('poleOdsazeni', v.odsazeni || 0); nastav('poleOd', (v.od || 0) * 100); nastav('poleDo', (v.do == null ? 1 : v.do) * 100);
        $('poleOtevrena').checked = !!v.otevrena; $('poleNaZacatek').checked = v.naZacatek !== false;
      }
    }
    function otevriOknoPole(ids, zaklad, v) {
      const skici = zaklad.uzly.filter(u => u.druh === 'skica');
      $('poleSkica').innerHTML = skici.map(u => `<option value="${u.id}">${u.nazev.replace(/[<&]/g, '')}</option>`).join('');
      oknoPole.querySelector('input[name=poleZdroj][value=skica]').disabled = !skici.length;
      const vybSkica = skici.find(u => ids.includes(u.id));
      if (vybSkica) { $('poleSkica').value = vybSkica.id; if (ids.length > 1) ids.splice(ids.indexOf(vybSkica.id), 1); }
      // křivka: vybraná skica, jinak skica v projektu (kdo si ji nakreslil, chce ji použít), jinak okraj plochy
      oknoPole.querySelector(`input[name=poleZdroj][value=${skici.length ? 'skica' : 'plocha'}]`).checked = true;
      $('polePlochaInfo').textContent = 'Klikni na rovnou plochu tělesa kousek od okraje, podél kterého chceš kopie – vezme se obrys (vnější i otvoru), který je kliknutí nejblíž.';
      pole = { ids, zaklad, kopie: [], plocha: null, v: null };
      if (v) vyplnPole(v);
      oknoPole.showModal();
      const prvni = oknoPole.querySelector('input:not([type=radio]):not([hidden])');
      if (prvni && !v) { prvni.focus(); prvni.select && prvni.select(); }
      aktualizujPole();
    }
    M.otevriPole = function () {
      const ids = M.vybraneVolne().map(u => u.id);
      if (!ids.length) return;
      const ob = M.obalkaVice(M.vybraneUzly());
      $('poleDx').value = M.mm(ob.max[0] - ob.min[0] + 5, 2); $('poleDy').value = M.mm(ob.max[1] - ob.min[1] + 5, 2); $('poleDz').value = '0';
      otevriOknoPole(ids, M.zacniUpravu(), null);
    };
    /** Upravit pole: seskupené pole s uloženými parametry se rozloží, kopie zmizí a okno se otevře s původním nastavením. */
    M.upravPole = function (id) {
      const g = M.najdiUzel(M.app.dok, id);
      if (!g || !g.pole || g.zamceno) return;
      const zaklad0 = M.zacniUpravu();
      const r = M.rozdelSkupiny(zaklad0, [id]);
      const n = Math.max(1, Math.min(g.pole.originalu || 1, r.ids.length));
      const dok = M.odeberUzly(r.dok, r.ids.slice(n));
      M.zmenDokument(dok, '', { docasne: true });
      $('poleSeskupit').checked = true;
      otevriOknoPole(r.ids.slice(0, n), dok, g.pole.v);
    };
    // pole podél křivky se seskupí (jde pak upravit v inspektoru); řada a kruh zůstávají jako dřív
    oknoPole.addEventListener('change', e => { if (e.target.name === 'poleTyp' && e.target.value === 'krivka') $('poleSeskupit').checked = true; });
    oknoPole.addEventListener('input', () => { if (pole) aktualizujPole(); });
    oknoPole.addEventListener('change', () => { if (pole) aktualizujPole(); });
    const zavriPole = ok => {
      if (!pole) return;
      const p = pole; pole = null;
      ukazKrivku(null);
      oknoPole.close();
      if (!ok) { M.zrusUpravu(); return; }
      let vyber = p.ids.concat(p.kopie);
      // seskupení je součástí téže úpravy: celé pole = jeden krok Zpět; parametry zůstanou ve skupině (Upravit pole)
      if ($('poleSeskupit').checked && vyber.length > 1) {
        const r = M.seskupUzly(M.app.dok, vyber, { nazev: 'Pole' });
        if (r.id) {
          const meta = p.v ? M.normalizujMetuPole({ v: p.v, originalu: p.ids.length }) : null;
          const dok = meta ? M.upravUzly(r.dok, [r.id], { pole: meta }) : r.dok;
          M.zmenDokument(dok, '', { docasne: true }); vyber = [r.id];
        }
      }
      M.nastavVyber(vyber);
      M.dokonciUpravu('Pole');
    };
    $('poleOk').onclick = () => zavriPole(true);
    $('poleZrusit').onclick = () => zavriPole(false);
    oknoPole.addEventListener('cancel', e => { e.preventDefault(); zavriPole(false); });

    // ------------------------------------------------------------ rozdělit rovinou
    const oknoRez = $('oknoRez');
    let rez = null, rovinaMesh = null, planSpojek = 0;
    const volbySpojek = () => ({ typ: $('rezSpojky').value, prumer: M.omez(cti('rezPrumer') || 6, 1, 100), hloubka: M.omez(cti('rezHloubka') || 8, 1, 200),
      vule: M.omez(cti('rezVule') || 0, 0, 2), pocet: M.omez(Math.round(cti('rezPocet') || 0), 0, 30), velikost: $('rezVelikost').value, zavit: $('rezZavit').value,
      sirka: M.omez(cti('rezSirka') || 0, 0, 1000), uhel: M.omez(cti('rezUhel') || 0, 0, 45), smer: $('rezSmer').value });
    /** Náhled řezu se spojkami: klik do obrysu spojku přidá, klik na spojku ji odebere. */
    function aktualizujSpojky(znovuMista) {
      planSpojek = 0;
      if (!rez) return;
      const v = volbySpojek(), info = $('rezInfo');
      $('rezSpojkyVolby').hidden = v.typ === 'zadne';
      for (const el of oknoRez.querySelectorAll('[data-spojky]')) el.hidden = !el.dataset.spojky.split(' ').includes(v.typ);
      $('rezOk').disabled = false;
      if (v.typ === 'zadne') return;
      const sit = S.telesa.svetovaSit(rez.id);
      const chyba = t => { info.textContent = '⚠ ' + t; $('rezOk').disabled = true; };
      if (!sit || !sit.idx.length) { $('rezNahled').innerHTML = ''; chyba('Těleso se ještě počítá – zkus to za chvíli.'); planSpojek = setTimeout(() => aktualizujSpojky(true), 500); return; }
      try {
        const klic = JSON.stringify(rez.rovina);
        if (!rez.pomoc || rez.klic !== klic || rez.sit !== sit.poz.length) { rez.pomoc = M.rezProSpojky(sit, rez.rovina); rez.klic = klic; rez.sit = sit.poz.length; znovuMista = true; }
        const R = rez.pomoc;
        if (!R.kontury.length) { $('rezNahled').innerHTML = ''; chyba('Rovina těleso neprotíná.'); return; }
        // osy řezu popsat podle světových os (u nakloněné roviny nejbližší)
        const osa = o => 'XYZ'[o.map(Math.abs).indexOf(Math.max(...o.map(Math.abs)))];
        $('rezSmer').options[0].textContent = osa(R.rovina.osy[0]); $('rezSmer').options[1].textContent = osa(R.rovina.osy[1]);
        const vrstvy = [{ trida: 'oblast', kontury: R.kontury.flat() }];
        if (v.typ === 'rybina') {
          nahled2D($('rezNahled'), vrstvy);
          const q = M.rybinaVRezu(R, v), a = q.delka / 2, b = q.sirka / 2, k = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => [q.stred[0] + (q.podelU ? x : y), q.stred[1] + (q.podelU ? y : x)]);
          nahled2D($('rezNahled'), vrstvy.concat({ trida: 'diry', kontury: [k] }));
          info.textContent = `Hrdlo rybiny ${M.mm(q.sirka, 1)} mm · pero je na dílu ${popisStrany(-1)}`;
          return;
        }
        const auto = znovuMista || !rez.mista ? M.mistaSpojek(R, v) : null;
        if (auto) { rez.mista = auto.mista; rez.rMax = auto.rMax; }
        const r = v.typ === 'srouby' ? parseFloat(v.velikost.slice(1)) * 0.75 : v.prumer / 2, hl = rez.mista.map(m => M.hloubkaSpojkyVMiste(R, m, v));
        const dobre = rez.mista.filter((m, i) => hl[i] > 0), spatne = rez.mista.filter((m, i) => !(hl[i] > 0));
        nahled2D($('rezNahled'), vrstvy.concat({ trida: 'diry', kontury: dobre.map(([x, y]) => M.obrysDiry('kruh', x, y, 2 * r)) }, { trida: 'spatne', kontury: spatne.map(([x, y]) => M.obrysDiry('kruh', x, y, 2 * r)) }));
        if (!rez.mista.length) { chyba(`Spojka se do řezu nevejde. Nejširší místo snese průměr asi ${M.mm(Math.max(0, 2 * (rez.rMax - v.vule)), 1)} mm; kolem i za ní musí zbýt 1,2 mm stěny.`); return; }
        if (spatne.length) { chyba('Červená spojka by vyšla z materiálu ven – klikni na ni (odebere se) nebo ji zmenši.'); return; }
        const kratke = v.typ === 'srouby' ? 0 : hl.filter(h => h < v.hloubka - 1e-6).length;
        info.textContent = [`Spojky: ${rez.mista.length}`, ...(kratke ? [`zkrácené podle tloušťky materiálu: ${kratke}`] : []), v.typ === 'koliky' ? `kolíky jsou na dílu ${popisStrany(-1)}` : v.typ === 'srouby' ? `hlavy jsou na dílu ${popisStrany(1)}` : 'kolíky se vloží vedle tělesa',
          'klikem do obrysu spojku přidáš nebo odebereš'].join(' · ');
      } catch (e) { chyba(e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.'); }
    }
    /** Kterou část řezu má strana (±1): slovo podle hlavní osy normály, stejně jako názvy částí. */
    function popisStrany(strana) {
      const n = rez.rovina.normala, i = n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))), kl = n[i] * strana > 0;
      return [['vlevo', 'vpravo'], ['vpředu', 'vzadu'], ['dole', 'nahoře']][i][kl ? 1 : 0];
    }
    const naplanujSpojky = znovu => { rez.znovu = rez.znovu || znovu; clearTimeout(planSpojek); planSpojek = setTimeout(() => { const z = rez && rez.znovu; if (rez) rez.znovu = false; aktualizujSpojky(z); }, 120); };
    $('rezNahled').addEventListener('click', e => {
      const svg = $('rezNahled').querySelector('svg');
      if (!rez || !svg || !rez.mista || $('rezSpojky').value === 'rybina' || $('rezSpojky').value === 'zadne') return;
      const b = svg.createSVGPoint(); b.x = e.clientX; b.y = e.clientY;
      const p = b.matrixTransform(svg.getScreenCTM().inverse()), x = Math.round(p.x * 10) / 10, y = Math.round(-p.y * 10) / 10, v = volbySpojek();
      const r = v.typ === 'srouby' ? parseFloat(v.velikost.slice(1)) * 0.75 : v.prumer / 2;
      const i = rez.mista.findIndex(m => Math.hypot(m[0] - x, m[1] - y) <= Math.max(r, 1.5));
      if (i >= 0) rez.mista = rez.mista.filter((m, k) => k !== i);
      else if (rez.pomoc.uvnitr(x, y)) rez.mista = rez.mista.concat([[x, y]]);
      else return;
      aktualizujSpojky(false);
    });
    function aktualizujRez() {
      const u = M.najdiUzel(M.app.dok, rez.id);
      const r = M.rovinaRozdeleni(u, vybrano(oknoRez, 'rezOsa'), cti('rezPoloha') || 0, [cti('rezA') || 0, cti('rezB') || 0]);
      rez.rovina = r;
      const ob = M.obalkaUzlu(u);
      const vel = Math.hypot(ob.max[0] - ob.min[0], ob.max[1] - ob.min[1], ob.max[2] - ob.min[2]) * 1.2 + 5;
      if (!rovinaMesh) {
        rovinaMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xff6a3d, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
        rovinaMesh.renderOrder = 5;
        S.scena.add(rovinaMesh);
      }
      rovinaMesh.scale.set(vel, vel, 1);
      rovinaMesh.position.set(...r.bod);
      rovinaMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...r.normala));
      M.prekresli();
      naplanujSpojky(false);
    }
    function zavriRez(ok) {
      if (!rez) return;
      const r = rez, sp = volbySpojek();
      if (ok && sp.typ !== 'zadne') { clearTimeout(planSpojek); aktualizujSpojky(!!r.znovu); r.znovu = false; if ($('rezOk').disabled) return; }
      rez = null; clearTimeout(planSpojek);
      oknoRez.close();
      if (rovinaMesh) { S.scena.remove(rovinaMesh); rovinaMesh.geometry.dispose(); rovinaMesh.material.dispose(); rovinaMesh = null; M.prekresli(); }
      if (!ok) return;
      let v;
      const mezera = M.omez(cti('rezMezera') || 0, 0, 1000);
      try {
        v = sp.typ === 'zadne' ? M.rozdelRovinou(M.app.dok, r.id, r.rovina, mezera)
          : M.rozdelSeSpojkami(M.app.dok, r.id, r.rovina, mezera, Object.assign(sp, { mista: r.mista }), r.pomoc);
      }
      catch (e) { Dialog.chyba(e.message); return; }
      if (!v.ids.length) return;
      M.zmenDokument(v.dok, 'Rozdělit rovinou');
      M.nastavVyber(v.ids.concat(v.volne || []));
      if (v.info) { Dialog.info(`Rozděleno · ${v.info}`); return; }
      Dialog.info('Těleso rozděleno na dvě části (skupiny – jdou dál upravovat; zrušením seskupení se vrátí jejich části).');
    }
    M.otevriRez = function () {
      const u = M.vybraneVolne();
      if (u.length !== 1) { Dialog.chyba('Vyber jedno těleso, které chceš rozdělit.'); return; }
      rez = { id: u[0].id };
      const dira = u[0].role === 'dira';                  // do díry spojky nepatří
      if (dira) $('rezSpojky').value = 'zadne';
      $('rezSpojky').disabled = dira;
      if (M.mojeVule && M.mojeVule() != null) $('rezVule').value = M.mm(M.mojeVule(), 3);
      oknoRez.showModal();
      aktualizujRez();
    };
    // změna spojky (typ, průměr, počet…) rozmístí spojky znovu; posun roviny je přepočítá sám
    const zmenaRezu = e => { if (!rez) return; const s = e.target.closest('#rezSpojkyVolby') || e.target.id === 'rezSpojky'; aktualizujRez(); if (s) naplanujSpojky(true); };
    oknoRez.addEventListener('input', zmenaRezu);
    oknoRez.addEventListener('change', zmenaRezu);
    $('rezOk').onclick = () => zavriRez(true);
    $('rezZrusit').onclick = () => zavriRez(false);
    oknoRez.addEventListener('cancel', e => { e.preventDefault(); zavriRez(false); });

    // ------------------------------------------------------------ vzor děr
    const oknoDer = $('oknoDer');
    let der = null;
    const volbyDer = () => ({ tvar: $('derTvar').value, velikost: M.omez(cti('derVelikost') || 3, 0.3, 500), rozestup: M.omez(cti('derRozestup') || 6, 0.3, 2000),
      rozlozeni: vybrano(oknoDer, 'derRozlozeni'), okraj: Math.max(0, cti('derOkraj') || 0), hloubka: Math.max(0, cti('derHloubka') || 0),
      pocet: vybrano(oknoDer, 'derRezim') === 'pocet' ? [M.omez(Math.round(cti('derPocetX') || 1), 1, 200), M.omez(Math.round(cti('derPocetY') || 1), 1, 200)] : null });
    function aktualizujDer() {
      const v = volbyDer();
      const poctem = vybrano(oknoDer, 'derRezim') === 'pocet';
      $('derRadekRozestup').hidden = poctem; $('derRadekPocet').hidden = !poctem;
      // rozměr plochy (obálka oblasti) – ať je jasné, kolik děr se vejde
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const k of der.plocha.oblast) for (const [x, y] of k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      $('derPlocha').textContent = `Plocha ${M.mm(x1 - x0, 1)} × ${M.mm(y1 - y0, 1)} mm`;
      try { der.stredy = M.stredyDer(der.plocha.oblast, v); }
      catch (e) {
        der.stredy = [];
        nahled2D($('derNahled'), [{ trida: 'oblast', kontury: der.plocha.oblast }]);
        $('derInfo').textContent = '⚠ ' + e.message;
        $('derOk').disabled = true;
        return;
      }
      nahled2D($('derNahled'), [{ trida: 'oblast', kontury: der.plocha.oblast }, { trida: 'diry', kontury: der.stredy.map(([x, y]) => M.obrysDiry(v.tvar, x, y, v.velikost)) }]);
      $('derInfo').textContent = !der.stredy.length ? '⚠ Na plochu se nevejde žádná díra – zmenši okraj, velikost nebo rozestup.'
        : der.stredy.length === 1 && !v.pocet ? '1 díra – při tomto rozestupu a odstupu od kraje se víc nevejde. Zmenši rozestup nebo odstup, nebo zvol „Počtem děr po celé ploše“.'
        : M.pocet(der.stredy.length, 'díra', 'díry', 'děr');
      $('derOk').disabled = !der.stredy.length;
    }
    M.otevriVzorDer = function (zasah) {
      const u = M.najdiUzel(M.app.dok, zasah.id);
      if (!u || u.zamceno || u.role === 'dira') { Dialog.chyba('Klikni na plochu plného (nezamčeného) tělesa.'); return; }
      const sit = S.telesa.svetovaSit(u.id);
      if (!sit || zasah.trojuhelnik == null) return;
      const plocha = M.oblastPlochy(sit, zasah.trojuhelnik);
      if (!plocha.oblast.length) { Dialog.chyba('Tady není rovná plocha.'); return; }
      der = { id: u.id, plocha };
      oknoDer.showModal();
      aktualizujDer();
    };
    oknoDer.addEventListener('input', () => { if (der) aktualizujDer(); });
    oknoDer.addEventListener('change', () => { if (der) aktualizujDer(); });
    $('derOk').onclick = () => {
      const d = der; der = null;
      oknoDer.close();
      const r = M.vzorDer(M.app.dok, d.id, d.plocha, volbyDer());
      if (!r.id) return;
      M.zmenDokument(r.dok, 'Vzor děr');
      M.nastavVyber([r.id]);
      Dialog.info(`${r.pocet === 1 ? 'Vyvrtána' : r.pocet <= 4 ? 'Vyvrtány' : 'Vyvrtáno'} ${M.pocet(r.pocet, 'díra', 'díry', 'děr')} (skupina – díry jsou uvnitř jako skica, jde upravit dvojklikem po zrušení seskupení).`);
    };
    $('derZrusit').onclick = () => { der = null; oknoDer.close(); };
    oknoDer.addEventListener('cancel', () => { der = null; });

    // ------------------------------------------------------------ závit na válec
    const oknoZv = $('oknoZavitValec');
    let zv = null;
    function aktualizujZv() {
      const typ = vybrano(oknoZv, 'zvTyp'), u = M.najdiUzel(M.app.dok, zv.id), D = u.rozmer[0], H = u.rozmer[2];
      $('zvRadekPrumer').hidden = typ !== 'vnitrni';
      const d = typ === 'vnitrni' ? (cti('zvPrumer') || D * 0.6) : D;
      const p = cti('zvStoupani') > 0 ? cti('zvStoupani') : M.stoupaniPro(d), L0 = cti('zvDelka'), L = Math.min(L0 || 0, H);
      const chyby = [];
      if (!(L0 > 0)) chyby.push('Zadej délku závitu.');
      if (!isFinite(cti('zvVule')) || cti('zvVule') < 0 || cti('zvVule') > 2) chyby.push('Vůle musí být číslo 0 až 2 mm.');
      if (typ === 'vnitrni' && d >= D - 1) chyby.push('Průměr závitu musí být aspoň o 1 mm menší než válec.');
      if ($('zvStoupani').value.trim() && !isFinite(cti('zvStoupani'))) chyby.push('Stoupání není číslo.');
      $('zvInfo').textContent = `Válec ⌀\u00a0${M.mm(D, 1)} × ${M.mm(H, 1)}\u00a0mm. Závit ⌀\u00a0${M.mm(d, 1)}\u00a0mm, stoupání ${M.mm(p, 2)}\u00a0mm, ${M.mm(L / p, 1)} závitů`
        + (L0 > H ? ` (délka zkrácena na výšku válce ${M.mm(H, 1)}\u00a0mm)` : '') + '.'
        + (() => {
          // průměr a stoupání normovaného závitu (⌀ 20 / 2,5 = M20): poradit normu, jinak vlastní průměr
          const norma = Object.keys(M.ZAVITY).find(k => /^M/.test(k) && Math.abs(M.ZAVITY[k][0] - d) < 1e-6 && Math.abs(M.ZAVITY[k][1] - p) < 1e-6);
          const zavitTxt = norma ? `Závit = ${norma.replace('.', ',')}` : `Závit = Vlastní průměr, ⌀\u00a0${M.mm(d, 1)}, stoupání ${M.mm(p, 2)}`;
          return typ === 'vnejsi' ? ` Matici k němu: díl Matice, ${zavitTxt}.` : ` Šroub k ní: díl Šroub, ${zavitTxt}.`;
        })();
      $('zvChyba').textContent = chyby.length ? '⚠ ' + chyby.join(' ') : '';
      $('zvOk').disabled = !!chyby.length;
    }
    M.otevriZavitNaValec = function () {
      const u = M.vybraneVolne()[0];
      if (!u || M.vybraneVolne().length !== 1 || u.druh !== 'valec') { Dialog.chyba('Vyber jeden Válec (Tvary → Válec). Trubka, kužel ani importovaný model nejdou – závit potřebuje tvar Válec.'); return; }
      if (u.role === 'dira') { Dialog.chyba('Vybraný válec je díra – závit jde jen na plné těleso. Pro závitovou díru použij díl Díra se závitem.'); return; }
      if (Math.abs(u.rozmer[0] - u.rozmer[1]) > 1e-3 * u.rozmer[0]) { Dialog.chyba('Válec musí mít kruhový průřez (stejný rozměr X a Y).'); return; }
      zv = { id: u.id };
      $('zvDelka').value = M.mm(Math.min(u.rozmer[2], Math.max(5, u.rozmer[2] * 0.4)), 1);
      $('zvPrumer').value = M.mm(Math.round(u.rozmer[0] * 0.6), 1);
      const v = M.mojeVule && M.mojeVule();
      $('zvVule').value = M.mm(v != null ? Math.max(0.1, v) : 0.2, 2);
      $('zvChyba').textContent = '';
      oknoZv.showModal(); aktualizujZv();
    };
    oknoZv.addEventListener('input', () => { if (zv) aktualizujZv(); });
    oknoZv.addEventListener('change', () => { if (zv) aktualizujZv(); });
    $('zvZrusit').onclick = () => { zv = null; oknoZv.close(); };
    $('zvOk').onclick = () => {
      const typ = vybrano(oknoZv, 'zvTyp'), z = zv; zv = null; oknoZv.close();
      try {
        const r = M.zavitNaValec(M.app.dok, z.id, { typ, prumer: cti('zvPrumer'), delka: cti('zvDelka'), stoupani: cti('zvStoupani') > 0 ? cti('zvStoupani') : 0, vule: cti('zvVule') });
        M.zmenDokument(r.dok, typ === 'vnejsi' ? 'Vnější závit na válec' : 'Vnitřní závit do válce');
        M.nastavVyber([r.id]);
      } catch (e) { Dialog.chyba('Závit nejde udělat: ' + e.message); }
    };

    // ------------------------------------------------------------ skládačka (puzzle N × M)
    const oknoSkl = $('oknoSkladacka');
    const volbySkl = () => ({ nx: M.omez(Math.round(cti('sklNx') || 1), 1, 30), ny: M.omez(Math.round(cti('sklNy') || 1), 1, 30),
      L: M.omez(cti('sklL') || 25, 5, 500), odsazeni: M.omez(cti('sklO') || 0, 0, 2), vyska: M.omez(cti('sklH') || 3, 0.4, 100),
      rozlozene: vybrano(oknoSkl, 'sklRozlozeni') === 'rozlozene' });
    const infoSkl = () => {
      const v = volbySkl(), sir = v.nx * v.L + (v.rozlozene ? (v.nx - 1) * Math.max(4, v.L * 0.35) : 0), hl = v.ny * v.L + (v.rozlozene ? (v.ny - 1) * Math.max(4, v.L * 0.35) : 0);
      $('sklInfo').textContent = `${M.pocet(v.nx * v.ny, 'dílek', 'dílky', 'dílků')}, celkem ${M.mm(sir, 0)} × ${M.mm(hl, 0)} mm, mezera mezi dílky ${M.mm(2 * v.odsazeni, 2)} mm.`
        + (v.nx * v.ny > 200 ? ' ⚠ Hodně dílků – výpočet chvíli potrvá.' : '');
    };
    M.otevriSkladacku = function () {
      const v = M.mojeVule && M.mojeVule();
      if (v != null) $('sklO').value = M.mm(v / 2, 3);
      infoSkl(); oknoSkl.showModal();
    };
    oknoSkl.addEventListener('input', infoSkl);
    oknoSkl.addEventListener('change', infoSkl);
    $('sklZrusit').onclick = () => oknoSkl.close();
    /** Vloží skládačku na střed pohledu (pro testy volatelné přímo). */
    M.vlozSkladacku = function (v) {
      // místo pro celou skládačku (ne jen jeden dílek) – ať neskončí přes okraj desky
      const kr = v.L + (v.rozlozene ? Math.max(4, v.L * 0.35) : 0);
      const m = M.mistoProTvar ? M.mistoProTvar('puzzle', [v.nx * kr, v.ny * kr, v.vyska || 3]) : null;
      const uzly = M.uzlySkladacky(Object.assign({ stred: m && m.poloha ? m.poloha.slice(0, 2) : [0, 0] }, v), M.app.dok);
      M.zmenDokument(M.pridejUzly(M.app.dok, uzly), 'Skládačka ' + v.nx + ' × ' + v.ny);
      M.nastavVyber(uzly.map(u => u.id));
      return uzly;
    };
    $('sklOk').onclick = async () => {
      const v = volbySkl(); oknoSkl.close();
      M.cekej('skladacka', `Skládám ${M.pocet(v.nx * v.ny, 'dílek', 'dílky', 'dílků')}…`, null, 0);
      await M.dejVykreslit();
      try { const uz = M.vlozSkladacku(v); if (S.zamerit) S.zamerit(uz.map(u => u.id)); await M.dejVykreslit(); }
      catch (e) { Dialog.chyba('Skládačku nejde vytvořit: ' + e.message); }
      finally { M.hotovoCekani('skladacka'); }
    };

    // ------------------------------------------------------------ moje vůle pro tisk (kalibrace)
    const oknoVule = $('oknoVule');
    const vuleSel = $('vuleHodnota');
    vuleSel.innerHTML = '<option value="">Výchozí vůle dílů</option>'
      + Array.from({ length: 16 }, (_, i) => ((i + 1) * 0.05)).map(v => `<option value="${v.toFixed(2)}">${M.mm(v, 2)} mm</option>`).join('');
    const infoVule = () => {
      const v = vuleSel.value === '' ? null : parseFloat(vuleSel.value);
      $('vuleInfo').textContent = v == null ? 'Díly se vkládají s vlastní výchozí vůlí.'
        : `Např. matice M10 dostane vůli ${M.mm(M.vulePro('matice', v).vule, 2)} mm, sada šroub + matice ${M.mm(v, 2)} mm, háček S ${M.mm(2 * v, 2)} mm na průměr trubky, puzzle odsazení ${M.mm(v / 2, 3)} mm.`;
    };
    M.otevriMojeVule = function () {
      const v = M.mojeVule();
      vuleSel.value = v == null ? '' : (Math.round(v * 20) / 20).toFixed(2);
      infoVule();
      oknoVule.showModal();
    };
    vuleSel.addEventListener('change', infoVule);
    // Enter v okně uloží (jako v ostatních oknech)
    oknoVule.addEventListener('keydown', e => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); $('vuleUlozit').click(); } });
    $('vuleVlozit').onclick = () => {
      oknoVule.close();
      M.pridejTvar('kalibraceVule', M.mistoProTvar ? M.mistoProTvar('kalibraceVule') : {});
      Dialog.info('Kalibrační destička vložena (vůle 0,10–0,50 mm, krok 0,10 – jde změnit v inspektoru). Vytiskni ji a výsledek zadej v Dílna → Moje vůle pro tisk.');
    };
    $('vuleUlozit').onclick = () => {
      M.mojeVule(vuleSel.value === '' ? null : parseFloat(vuleSel.value));
      oknoVule.close();
      const trvale = M.predvolbyTrvale() ? '' : ' Prohlížeč nedovoluje ukládat nastavení (soukromé okno?) – platí jen do zavření stránky.';
      Dialog.info((vuleSel.value === '' ? 'Díly se vkládají s výchozí vůlí.' : `Uloženo: ${M.mm(parseFloat(vuleSel.value), 2)}\u00a0mm – použije se u nově vložených dílů.`) + trvale);
      obnovPolozkuVule();
    };
    $('vuleZavrit').onclick = () => oknoVule.close();
    /** Položka v Dílně ukazuje uloženou vůli. */
    function obnovPolozkuVule() {
      const b = document.querySelector('#nabDilna [data-prikaz=mojeVule]'), v = M.mojeVule();
      if (b) b.textContent = v == null ? '🎯 Moje vůle pro tisk (kalibrace)…' : `🎯 Moje vůle pro tisk: ${M.mm(v, 2)}\u00a0mm…`;
    }
    obnovPolozkuVule();

    // ------------------------------------------------------------ obalit SVG kolem válce
    const oknoObal = $('oknoObal');
    let obal = null;
    const vstupObal = document.createElement('input');
    vstupObal.type = 'file'; vstupObal.accept = '.svg'; vstupObal.hidden = true; vstupObal.id = 'vstupObal';
    document.body.appendChild(vstupObal);
    function aktualizujObal() {
      $('obalTloustkaRadek').hidden = vybrano(oknoObal, 'obalCo') !== 'obrys';
      try { obal.kontury = M.svgNaKontury(obal.svg, vybrano(oknoObal, 'obalCo'), cti('obalTloustka') || 0); }
      catch (e) { obal.kontury = null; $('obalChyba').textContent = '⚠ ' + e.message; $('obalOk').disabled = true; $('obalNahled').innerHTML = ''; return; }
      $('obalChyba').textContent = '';
      const sirka = cti('obalSirka') > 0 ? cti('obalSirka') : obal.kontury.sirka;
      const k = sirka / obal.kontury.sirka;
      obal.konturyMm = obal.kontury.kontury.map(o => o.map(([x, y]) => [x * k, y * k]));
      const obvod = 2 * Math.PI * obal.R;
      $('obalInfo').textContent = `Válec ⌀ ${M.mm(obal.R * 2, 1)} mm (obvod ${M.mm(obvod, 1)} mm), vzor ${M.mm(sirka, 1)} × ${M.mm(obal.kontury.vyska * k, 1)} mm`;
      const moc = sirka > obvod * 0.97;
      if (moc) $('obalChyba').textContent = '⚠ Vzor je delší než obvod válce – zmenši šířku.';
      $('obalOk').disabled = moc;
      nahled2D($('obalNahled'), [{ trida: 'diry', kontury: obal.konturyMm }]);
    }
    M.otevriObal = function () {
      const u = M.vybraneVolne();
      if (u.length !== 1) { Dialog.chyba('Vyber jeden válec (nebo jiné těleso s osou Z), kolem kterého se má vzor ovinout.'); return; }
      obal = { id: u[0].id, R: u[0].rozmer[0] / 2 };
      vstupObal.click();
    };
    vstupObal.addEventListener('change', async () => {
      const f = vstupObal.files[0];
      vstupObal.value = '';
      if (!f || !obal) return;
      try { obal.svg = M.ctiSvg(await f.text()); } catch (e) { Dialog.chyba(f.name + ': ' + e.message); return; }
      obal.nazev = f.name.replace(/\.[^.]+$/, '');
      const u = M.najdiUzel(M.app.dok, obal.id);
      $('obalVyska').value = M.mm(u.rozmer[2] / 2, 2);
      $('obalSirka').value = '';
      oknoObal.showModal();
      aktualizujObal();
    });
    /** Ovine vzor (obrysy v mm) kolem válce id; pro testy volatelné přímo. */
    M.obalitVzorem = function (id, konturyMm, volby) {
      const u = M.najdiUzel(M.app.dok, id);
      const R = u.rozmer[0] / 2, vyryty = volby.rezim === 'vyryty';
      const o = M.normalizujUzel({ druh: 'obalSvg', nazev: volby.nazev || 'Ovinutý vzor', role: vyryty ? 'dira' : 'teleso',
        barva: volby.barva || '#e5533c', param: { kontury: konturyMm, polomer: R, hloubka: volby.hloubka, rezim: volby.rezim }, poloha: [0, 0, 0] });
      // osa vzoru = osa válce (lokální Z), výška středu vzoru nad spodkem válce, natočení kolem osy
      const q = M.quatUzlu(u).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (volby.natoceni || 0) * Math.PI / 180));
      const pocatek = new THREE.Vector3(0, 0, -u.rozmer[2] / 2 + volby.vyska).applyMatrix4(M.tuhaMaticeUzlu(u));
      const n = M.normalizujUzel(Object.assign({}, o, { rotace: M.rotaceZQuat(q), poloha: new THREE.Vector3(...o.stred).applyQuaternion(q).add(pocatek).toArray() }));
      const r = M.seskupUzly(M.pridejUzly(M.app.dok, [n]), [id, n.id], { nazev: u.nazev + ' se vzorem', barevne: !vyryty });
      M.zmenDokument(r.dok, 'Ovinout vzorem');
      M.nastavVyber([r.id]);
      return r.id;
    };
    oknoObal.addEventListener('input', () => { if (obal && obal.svg) aktualizujObal(); });
    oknoObal.addEventListener('change', () => { if (obal && obal.svg) aktualizujObal(); });
    $('obalOk').onclick = () => {
      const o = obal; obal = null;
      oknoObal.close();
      const u = M.najdiUzel(M.app.dok, o.id), h = u ? u.rozmer[2] : 1000;
      M.obalitVzorem(o.id, o.konturyMm, { rezim: vybrano(oknoObal, 'obalRezim'), hloubka: M.omez(cti('obalHloubka') || 1, 0.05, 100),
        vyska: M.omez(cti('obalVyska') || 0, 0, h), natoceni: cti('obalNatoceni') || 0, nazev: o.nazev });
    };
    $('obalZrusit').onclick = () => { obal = null; oknoObal.close(); };
    oknoObal.addEventListener('cancel', () => { obal = null; });

    // těleso, se kterým okno pracuje, mezitím zmizelo (Zpět, otevření jiného projektu): okno zavřít, jinak by další změna pole spadla
    M.na('dokument', () => {
      const pryc = o => o && o.id && !M.najdiUzel(M.app.dok, o.id);
      if (pryc(rez)) zavriRez(false);
      if (pryc(zv)) { zv = null; oknoZv.close(); }
      if (pryc(obal)) { obal = null; if (oknoObal.open) oknoObal.close(); }
    });
  };
})(MDL);
