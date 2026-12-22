/* Modelář 3D – popisek vyrytý do dílu (Úpravy → 🔖): text se šablonou ({nazev}, {rozmer}, {varianta}, proměnné), který se
   sám přepočítá po přejmenování, změně rozměru, proměnné nebo varianty. Dopočet drží posluchač 'dokument'. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  M.vytvorPopisky = function (S) {
    // ------------------------------------------------------------ písma a dopočet textů
    const nacitaSe = new Map(), nejde = new Set();
    /** Načte písmo popisků; false = nejde (offline). */
    M.nactiPismoPopisku = function (id) {
      if (M.pismaPopisku.has(id)) return Promise.resolve(true);
      if (!nacitaSe.has(id)) nacitaSe.set(id, Promise.resolve().then(() => FONTY.opentype(id)).then(f => { M.pismaPopisku.set(id, f); nejde.delete(id); return true; }).catch(e => {
        console.error('Modelář: písmo popisku nejde načíst', e);
        if (!nejde.has(id)) { nejde.add(id); Dialog.chyba('Písmo popisku nejde načíst: ' + e.message); }
        return false;
      }).finally(() => nacitaSe.delete(id)));
      return nacitaSe.get(id);
    };
    /** Před exportem variant: písma všech popisků v paměti. */
    M.pripravPopisky = dok => Promise.all(M.pismaVPopiscich(dok).map(M.nactiPismoPopisku));
    function dopocitej() {
      if (M.app.uprava) return;
      const r = M.aktualizujPopisky(M.app.dok);
      if (r.zmenenych) M.zmenDokument(r.dok, 'Popisek', { nahraditPosledni: true });
      const chybi = r.pisma.filter(p => !nejde.has(p));
      if (chybi.length) Promise.all(chybi.map(M.nactiPismoPopisku)).then(v => { if (v.some(Boolean)) dopocitej(); });
    }
    M.na('dokument', e => { if (!(e && e.docasne)) dopocitej(); });

    // ------------------------------------------------------------ panel
    let upravovany = null;                               // id popisku, který se mění (jinak nový)
    const obsah = k => Math.abs(k.reduce((s, a, i) => { const b = k[(i + 1) % k.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, dilUpravovaneho = () => (M.app.dok.uzly.find(u => M.popiskyUzlu(u).some(p => p.id === upravovany)) || {}).id;
    const teleso = m => M.najdiUzel(M.app.dok, m.id);
    const param = m => ({ sablona: $('popText').value, font: $('popFont').value, velikost: M.cisloPole('popVelikost', 'Velikost písma', 1, 300), hloubka: M.cisloPole('popHloubka', 'Hloubka', 0.1, 20),
      druh: $('popDruh').value, sirka: $('popVejit').checked && m ? Math.round(m.sirka * 90) / 100 : 0, vyska: $('popVejit').checked && m ? Math.round(m.vyska * 90) / 100 : 0 });
    /** Parametry s hotovým textem a obrysy pro náhled a uložení. */
    function hotovy(p, u) {
      const dok = M.app.dok, i = M.aktivniVarianta(dok), t = M.textPopisku(p.sablona, { rozsah: M.hodnotyPromennych(dok), nazev: u.nazev, rozmer: M.rozmerDilu(u), varianta: i >= 0 ? M.varianty(dok)[i].nazev : '', vule: M.mojeVule() });
      const kontury = t.text ? M.konturyPopisku(t.text, p.font, p.velikost) : [];
      if (!kontury) M.nactiPismoPopisku(p.font).then(ok => { if (ok) N.prepocitej(); });
      return Object.assign({}, p, { text: t.text, kontury: kontury || [], konturyPro: `${t.text}|${p.font}|${p.velikost}`, _chyby: t.chyby, _ceka: !kontury });
    }
    const N = M.panelNaPlose(S, {
      id: 'pop', nadpis: '🔖 Popisek na dílu', navod: 'popisek', tesneTeleso: true, ok: 'Přidat',
      rezimy: { popisek: 'Popisek: klikni na plochu, kam text patří' },
      telo: `<div class="radek"><label for="popText">Text</label><input id="popText" class="text-param" value="{nazev}" maxlength="200" spellcheck="false" autocomplete="off"></div>
        <div class="np-cipy" id="popPole" role="group" aria-label="Vložit do textu"></div>
        <div class="radek"><label for="popFont">Písmo</label><select id="popFont" data-i18n="ne">${M.volbyHtml(M.PISMA, 'libsans')}</select></div>
        <div class="radek"><label for="popVelikost">Velikost písma</label><input id="popVelikost" value="6" inputmode="decimal"> mm</div>
        <div class="radek"><label for="popDruh">Provedení</label><select id="popDruh"><option value="vyryty">Vyrytý</option><option value="vystouply">Vystouplý</option></select></div>
        <div class="radek"><label for="popHloubka">Hloubka / výška písma</label><input id="popHloubka" value="0,6" inputmode="decimal"> mm</div>
        <div class="radek"><label for="popUhel">Natočení</label><input id="popUhel" value="0" inputmode="decimal"> °</div>
        <label class="zaskrt"><input type="checkbox" id="popVejit" checked> Zmenšit, aby se vešel na plochu</label>
        <div class="radek"><button type="button" class="tl" id="popDospod" title="Doprostřed spodní plochy vybraného tělesa">⬇ Do spodku dílu</button><button type="button" class="tl" id="popZdola" title="Podívat se na díl zespodu">👁 Zespodu</button></div>`,
      pripravit() {
        upravovany = null;
        const prom = (M.app.dok.promenne || []).slice(0, 8).map(p => p.jmeno);
        $('popPole').innerHTML = [['{nazev}', 'název'], ['{rozmer}', 'rozměr'], ['{varianta}', 'varianta'], ['{vule}', 'vůle'], ['|', 'nový řádek']].map(([v, t]) => `<button type="button" class="tl" data-vloz="${v}">${t}</button>`).join('')
          + prom.map(j => `<button type="button" class="tl" data-vloz="{${esc(j)}}" data-i18n="ne">${esc(j)}</button>`).join('');
        nadpis();
        M.nactiPismoPopisku($('popFont').value);
      },
      // upravovaný popisek je v ploše vyrytý: jeho písmena nejsou okraj plochy
      misto(m) { if (upravovany && m.id === dilUpravovaneho()) m.oblast = m.oblast.slice().sort((a, b) => obsah(b) - obsah(a)).slice(0, 1); },
      spocti(m) {
        const p = hotovy(param(m), teleso(m)), varovani = p._chyby.map(x => `„{${x}}“ neznám – napiš název proměnné, nazev, rozmer, sirka, hloubka, vyska, varianta nebo vule`), ceka = p._ceka, vystouply = p.druh === 'vystouply';
        delete p._chyby; delete p._ceka;
        if (!p.text) return { nejde: true, varovani: ['text je prázdný'], duchy: [] };
        if (ceka) return { nejde: true, info: 'Načítám písmo…', duchy: [] };
        const o = M.obrysyPopisku(p), tl = m.tloustka(), mala = p.velikost * o.meritko;
        const uhel = M.cisloPole('popUhel', 'Natočení', -360, 360), u = M.dilNaPlose('popisek', p, { bod: m.bod(), normala: m.normala, uhel }, { role: vystouply ? 'teleso' : 'dira', nazev: 'Popisek', barva: vystouply ? teleso(m).barva : '#8f99a6' });
        if (tl > 0 && !vystouply && p.hloubka > tl - 0.4) varovani.push(`je hlubší, než stěna snese (${M.mm(tl, 1)} mm)`);
        if (mala < 4) varovani.push(`písmo ${M.mm(mala, 1)} mm je na trysku 0,4 mm malé – aspoň 4 mm`);
        const f = uhel * Math.PI / 180, kde = (x, y) => m.odKraje(m.x + x * Math.cos(f) - y * Math.sin(f), m.y + x * Math.sin(f) + y * Math.cos(f));
        const mimo = [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => kde(a * o.w / 2, b * o.h / 2) < 0), bodu = o.k.reduce((s, k) => s + k.length, 0), po = Math.max(1, Math.floor(bodu / 400));
        if (mimo) varovani.push('text přesahuje plochu');
        else if (o.k.some(k => k.some(([x, y], i) => i % po === 0 && kde(x, y) < 0))) varovani.push('text vede přes díru v ploše – posuň ho');
        if (vystouply && m.normala[2] < -0.9) varovani.push('vystouplý text vespod by díl zvedl z desky – vyber Vyrytý');
        return { duchy: [u], uzel: u, param: p, varovani, info: `„${p.text.replace(/\|/g, ' / ')}“ · ${M.mm(o.w, 1)} × ${M.mm(o.h, 1)} mm` };
      },
      pridej(v, m) {
        if (upravovany) {
          const dok = M.upravVnorene(M.odeberPopisek(M.app.dok, upravovany), m.id, () => ({}));
          const id = M.najdiUzel(dok, m.id) ? m.id : null;
          if (!id) return null;
          const r = M.sloucitDoTelesa(dok, id, [v.uzel]);
          return { dok: M.aktualizujPopisky(r.dok).dok, vyber: [r.id], popis: 'Upravit popisek' };
        }
        const r = M.sloucitDoTelesa(M.app.dok, m.id, [v.uzel]);
        return { dok: M.aktualizujPopisky(r.dok).dok, vyber: [r.id], popis: 'Popisek' };
      },
    });
    const nadpis = () => { $('popNadpis').textContent = upravovany ? '🔖 Upravit popisek' : '🔖 Popisek na dílu'; $('popOk').textContent = upravovany ? 'Použít' : 'Přidat'; };
    $('popPole').addEventListener('click', e => {
      const b = e.target.closest('[data-vloz]'), i = $('popText');
      if (!b) return;
      const a = i.selectionStart != null ? i.selectionStart : i.value.length, z = i.selectionEnd != null ? i.selectionEnd : a;
      const pred = i.value.slice(0, a), mezera = pred && !/[\s|]$/.test(pred) && b.dataset.vloz !== '|' ? ' ' : '';
      i.value = pred + mezera + b.dataset.vloz + i.value.slice(z);
      const k = (pred + mezera + b.dataset.vloz).length;
      i.focus(); i.setSelectionRange(k, k);
      N.prepocitej();
    });
    $('popFont').addEventListener('change', () => M.nactiPismoPopisku($('popFont').value));
    $('popZdola').onclick = () => { const b = document.querySelector('[data-pohled="zdola"]'); if (b) b.click(); };
    /** Místo uprostřed spodní plochy tělesa id. */
    function dospod(id) {
      const z = M.spodniPlocha(S, id);
      if (!z) { Dialog.info('Těleso nemá rovný spodek – klikni na plochu, kam text patří.'); return false; }
      N.nastavMisto(z, 0, 0);
      return true;
    }
    $('popDospod').onclick = () => { const id = N.misto() ? N.misto().id : M.app.vyber[0], u = id && M.najdiUzel(M.app.dok, id); if (u && u.role !== 'dira' && !u.zamceno) dospod(id); else Dialog.info('Vyber těleso, do kterého se má popisek vyrýt.'); };

    /** Dokument bez popisku id (skupina, ve které zbyl jen jeden díl beze změny, se rozbalí). */
    M.odeberPopisek = function (dok, id) {
      const bez = u => {
        if (!u.deti || !M.popiskyUzlu(u).some(x => x.id === id)) return u;
        const deti = u.deti.filter(d => d.id !== id).map(bez);
        if (deti.length === u.deti.length) return M.prestavSkupinu(u, deti);
        const cista = !u.occt && !u.sitUprava && !u.vypnuto && !u.pole && !(u.promenne && u.promenne.length) && u.rozmer.every((r, i) => Math.abs(r - u.zaklad[i]) < 1e-9) && !u.zrcadlo.some(Boolean) && !u.rotace.some(Boolean);
        // skupina vznikla jen kvůli popisku: zase samotné těleso (se jménem, barvou a id skupiny)
        if (cista && deti.length === 1 && !u.barevne) return M.normalizujUzel(Object.assign({}, deti[0], { id: u.id, nazev: u.nazev, barva: u.barva, skryto: u.skryto, zamceno: u.zamceno, poloha: deti[0].poloha.map((x, i) => Math.round((x + u.poloha[i]) * 1e6) / 1e6) }));
        return M.prestavSkupinu(u, deti);
      };
      return Object.assign({}, dok, { uzly: dok.uzly.map(bez) });
    };
    M.otevriPopisek = function () {
      const vyb = M.vybraneVolne().filter(u => u.role !== 'dira');
      const bylo = N.stav().aktivni;
      N.spust('popisek');
      if (bylo || vyb.length !== 1) return;
      const u = vyb[0], p = M.popiskyDilu(u)[0];
      if (S.telesa.info().ceka) return;
      if (p) {
        upravovany = p.id; nadpis();
        $('popText').value = p.param.sablona; $('popFont').value = p.param.font; $('popVelikost').value = M.mm(p.param.velikost, 2); $('popHloubka').value = M.mm(p.param.hloubka, 2); $('popDruh').value = p.param.druh; $('popVejit').checked = p.param.sirka > 0;
        // poloha popisku ve světě: počátek a osa Z dílu přes všechny skupiny
        const mat = svetPopisku(u, p.id), bod = new THREE.Vector3(...p.stred.map(x => -x)).applyMatrix4(mat), z = new THREE.Vector3().setFromMatrixColumn(mat, 2).normalize(), zasah = zasahVBode(u.id, bod, z);
        if (zasah) {
          N.nastavMisto(zasah);
          const m = N.misto();
          if (m) {
            const d = bod.clone().sub(new THREE.Vector3(...m.stred)), x = new THREE.Vector3().setFromMatrixColumn(mat, 0).normalize();
            $('popX').value = M.mm(d.dot(m.osy.x), 2); $('popY').value = M.mm(d.dot(m.osy.y), 2);
            $('popUhel').value = M.mm(Math.atan2(x.dot(m.osy.y), x.dot(m.osy.x)) * 180 / Math.PI, 1);
            N.prepocitej();
          }
          return;
        }
      }
      $('popUhel').value = '0';
      M.nactiPismoPopisku($('popFont').value).then(() => { if (N.stav().aktivni && !N.misto()) dospod(u.id); });
    };
    function svetPopisku(u, id, rodic = new THREE.Matrix4()) {
      const m = rodic.clone().multiply(M.maticeUzlu(u));
      if (u.id === id) return m;
      for (const d of u.deti || []) { const r = svetPopisku(d, id, m); if (r) return r; }
      return null;
    }
    /** Trojúhelník plochy tělesa s normálou n, která leží v rovině bodu a je mu nejblíž. */
    function zasahVBode(id, bod, n) {
      const s = S.telesa.svetovaSit(id), p = s.poz, V = THREE.Vector3, a = new V(), b = new V(), c = new V(), t = new THREE.Triangle(), q = new V();
      let nej = null;
      for (let i = 0; i < s.idx.length; i += 3) {
        a.fromArray(p, s.idx[i] * 3); b.fromArray(p, s.idx[i + 1] * 3); c.fromArray(p, s.idx[i + 2] * 3); t.set(a, b, c);
        if (t.getArea() < 1e-6 || t.getNormal(q).dot(n) < 0.999 || Math.abs(a.clone().sub(bod).dot(n)) > 0.05) continue;
        const d = t.closestPointToPoint(bod, q).distanceTo(bod);
        if (!nej || d < nej.d) nej = { d, i: i / 3 };
      }
      return nej ? { id, trojuhelnik: nej.i, bod: bod.clone(), normala: n.clone() } : null;
    }
    M.popisekStav = () => Object.assign({ upravovany }, N.stav());
  };
})(MDL);
