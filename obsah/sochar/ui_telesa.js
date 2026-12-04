/* ============================================================
   sochar/ui_telesa.js – tělesa (seznam, přidat, duplikovat, zrcadlová kopie, sloučit), tisk (rovné dno, dutá
   socha, převisy, kontrola a hmotnost), soubory (otevřít/přidat STL/OBJ/3MF/.sochar, uložit projekt, 3MF),
   předávka s Modelářem a generátory (gen3d/predavka.js) a automatické ukládání rozpracované sochy (IndexedDB).
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH, app = SCH.app, zob = app.zob, $ = id => document.getElementById(id);
  const F = SCH.soubory, TK = SCH.tisk;

  /* ---------- seznam těles (nabídka Tělesa) ---------- */
  function vykresliTelesa() {
    const box = $('seznamTeles'); if (!box) return;
    box.innerHTML = app.telesa.map((t, i) => `<div class="teleso${i === app.aktivni ? ' aktivni' : ''}">
      <button class="tl jm" data-teleso="${i}" title="Aktivovat (sochá se na něm)">${i === app.aktivni ? '●' : '○'} ${esc(t.nazev)} <small>${app.cislo(t.sit.zivych())} △</small></button>
      <button class="tl ik" data-oko="${i}" aria-pressed="${t.viditelne}" title="${t.viditelne ? 'Skrýt' : 'Ukázat'}" ${i === app.aktivni ? 'disabled' : ''}>${t.viditelne ? '👁' : '◌'}</button>
      <button class="tl ik" data-prejmenuj="${i}" title="Přejmenovat">✎</button>
      <button class="tl ik" data-smaz="${i}" title="Smazat těleso" ${app.telesa.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('');
    $('telesaPocet').textContent = app.telesa.length > 1 ? ` (${app.telesa.length})` : '';
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  app.priZmeneTeles = vykresliTelesa;
  $('seznamTeles').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    e.stopPropagation();
    if (app.operace) return app.hlaska('Počkejte – ještě se počítá.', 1400);
    if (b.dataset.teleso) { app.prepniTeleso(+b.dataset.teleso); return vykresliTelesa(); }
    if (b.dataset.oko) {
      const i = +b.dataset.oko; app.telesa[i].viditelne = !app.telesa[i].viditelne;
      zob.nastavOstatni(app.telesa.filter((x, j) => j !== app.aktivni && x.viditelne)); return vykresliTelesa();
    }
    if (b.dataset.prejmenuj) {
      const t = app.telesa[+b.dataset.prejmenuj], n = await Dialog.zeptej('Název tělesa:', t.nazev);
      if (n && n.trim()) { t.nazev = n.trim().slice(0, 60); vykresliTelesa(); naplanujUlozeni(); }
      return;
    }
    if (b.dataset.smaz) {
      const i = +b.dataset.smaz, t = app.telesa[i];
      if (!(await Dialog.potvrd(`Smazat těleso „${t.nazev}“? (jde vrátit přes Zpět)`, { ok: 'Smazat' }))) return;
      app.zmenaSceny('Smazat těleso', () => { app.telesa.splice(i, 1); });
      app.nastavTelesa(app.telesa, Math.max(0, Math.min(app.aktivni >= i ? app.aktivni - 1 : app.aktivni, app.telesa.length - 1)), false);
    }
  });

  /** Nové těleso vedle scény (vpravo), aby nepřekrylo sochu. */
  function pridejTeleso(sit, nazev, vedle = true) {
    if (vedle && app.telesa.length) {
      const o = zob.obalSceny(), b = sit.obal(), vysoke = b.max[1] - b.min[1] > (o.max[1] - o.min[1]) * 0.3;
      // větší těleso (hlava, tvor) postavit na stejnou podložku, malé (koule…) doprostřed výšky
      sit.posun(o.max[0] + 5 - b.min[0], vysoke ? o.min[1] - b.min[1] : (o.min[1] + o.max[1]) / 2 - (b.min[1] + b.max[1]) / 2, (o.min[2] + o.max[2]) / 2 - (b.min[2] + b.max[2]) / 2);
      sit.normaly();
    }
    const t = app.noveTeleso(sit, nazev, vedle ? { stred: sit.obal().min.map((v, j) => (v + sit.obal().max[j]) / 2), osy: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] } : null);
    app.zmenaSceny(`Přidat těleso ${nazev}`, () => { app.telesa.push(t); });
    app.nastavTelesa(app.telesa, app.telesa.length - 1, false);
    zob.vycentruj();
    return t;
  }
  app.pridejTeleso = pridejTeleso;

  function duplikuj(zrcadlove) {
    app.pripravSit();
    const t = app.aktivniT(), s = t.sit.kopie();
    // zrcadlová kopie („druhé ucho“) podle roviny X hlavní sochy (prvního tělesa), ne podle vlastního středu
    const hl = app.telesa[0], zr = app.aktivni === 0 ? app.zrc : new SCH.Zrcadlo({ stred: hl.zrcStred.slice(), osy: hl.zrcOsy.map(a => a.slice()) });
    if (zrcadlove) {
      SCH.zrcadlo.prevrat(s, zr, 0);
      const a = t.sit.obal(), b = s.obal();
      if (Math.abs(a.min[0] - b.min[0]) + Math.abs(a.max[0] - b.max[0]) < 0.05 * (a.max[0] - a.min[0] + 1e-9)) app.hlaska('Těleso leží na rovině zrcadlení – kopie se s ním překrývá (pro druhé ucho nejdřív posuňte těleso stranou, Q)', 3500);
    }
    else { s.posun(8, 0, 0); s.normaly(); }
    // rámec kopie = rámec kopírovaného tělesa (u zrcadlové kopie zrcadlený rovinou hlavní sochy)
    const n = zr.osy[0], odraz = v => { const d = 2 * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]); return [v[0] - d * n[0], v[1] - d * n[1], v[2] - d * n[2]]; };
    const ramec = zrcadlove ? { stred: zr.zrcadli(t.zrcStred, 0), osy: t.zrcOsy.map(odraz) } : { stred: [t.zrcStred[0] + 8, t.zrcStred[1], t.zrcStred[2]], osy: t.zrcOsy };
    const nove = app.noveTeleso(s, `${t.nazev} ${zrcadlove ? '(zrcadlo)' : '(kopie)'}`, ramec);
    app.zmenaSceny(zrcadlove ? 'Zrcadlová kopie tělesa' : 'Duplikovat těleso', () => { app.telesa.push(nove); });
    app.nastavTelesa(app.telesa, app.telesa.length - 1, false);
  }

  const viditelne = () => app.telesa.filter(t => t.viditelne || t === app.aktivniT());
  async function slouc(remesh) {
    app.pripravSit();
    const tel = viditelne(); if (tel.length < 2) return Dialog.info('Ke sloučení jsou potřeba aspoň dvě viditelná tělesa.');
    const spojena = F.sloucit(tel.map(t => t.sit)), hl = tel[0], ramec = { stred: hl.zrcStred, osy: hl.zrcOsy };
    if (!remesh) {
      app.zmenaSceny('Spojit tělesa', () => { app.telesa = app.telesa.filter(t => !tel.includes(t)).concat([app.noveTeleso(spojena, 'Spojená socha', ramec)]); });
      return app.nastavTelesa(app.telesa, app.telesa.length - 1, false);
    }
    const L0 = Math.min(...tel.map(t => t.sit.delkaHran()));
    const v = await Dialog.zeptej(`Sloučit ${tel.length} ${tel.length < 5 ? 'tělesa' : 'těles'} do jednoho přesíťováním (překryvy se sjednotí). Velikost voxelu v mm:`, L0.toFixed(2).replace('.', ','));
    if (v === null) return;
    const h = app.cisloZ(v); if (!(h > 0.02)) return Dialog.chyba('Zadejte velikost voxelu v mm.');
    // výpočet nad spojenou sítí (parametrem – app.sit zůstává), výsledek jako jediné těleso
    await app.sZamkem(async () => {
      const pred = app.snimekSceny();
      app.hlaska('Slučuji…', 60000);
      try {
        const n = await app.spustOperaci('remesh', { h }, spojena);
        if (!n.nT || !n.kontrola().uzavrena) throw new Error('výsledek není uzavřená síť');
        app.telesa = app.telesa.filter(t => !tel.includes(t)).concat([app.noveTeleso(n, 'Sloučená socha', ramec)]);
        app.hist.zaznamenejScenu('Sloučit tělesa', pred);
        app.nastavTelesa(app.telesa, app.telesa.length - 1, false);
        app.hlaska(`Sloučeno: ${app.cislo(n.nT)} trojúhelníků`);
      } catch (e) { app.skryjPrubeh(); Dialog.chyba('Sloučení selhalo: ' + e.message); }
    });
  }

  /* ---------- tisk ---------- */
  async function rovneDno() {
    app.pripravSit();
    const t = await Dialog.zeptej('Rovné dno: kolik mm od nejnižšího bodu srovnat do roviny (aby socha stála a tiskla se bez podpěr pod sebou)?', '2');
    if (t === null) return;
    const ob = app.sit.obal(), vyska = ob.max[1] - ob.min[1], v = app.cisloZ(t);
    if (!(v > 0)) return Dialog.chyba('Zadejte výšku v mm.');
    if (v > vyska / 2) return Dialog.chyba(`Srovnat lze nejvýš polovinu výšky tělesa (${(vyska / 2).toFixed(1).replace('.', ',')} mm).`);
    const s = app.sit, vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
    app.hist.zacni(s, 'Rovné dno'); app.hist.zaznamenej(s, 'poz', vse, s.nV);
    const d = TK.srovnejDno(s, v); app.hist.konec();
    s.normaly(); app.bvh.postav();
    zob.obnovVrcholy(null); zob.obnovMrizku(); app.obnovStav(); app.obnovMapu();
    app.hlaska(`Rovné dno: ${app.cislo(d.length)} vrcholů srovnáno, plocha ${Math.round(TK.plochaDna(s))} mm²`);
    // tenké části (kořeny, prsty) pod rovinou se zploštily na nulovou tloušťku → nabídnout opravu sítě
    if (d.prelozene && await Dialog.potvrd(`Tenké části pod rovinou dna se zploštily na nulovou tloušťku (${app.cislo(d.prelozene)} přeložených trojúhelníků) – tisk by tam selhal. Opravit síť voxelovým remeshem? (Jinak zkuste Zpět a menší výšku.)`, { ok: 'Opravit síť', zrus: 'Nechat' })) app.prikaz('remesh');
  }
  /** Je socha už dutá? (víc oddělených skořepin a vnitřní má obrácenou orientaci → objem < objem vnějšího obalu) */
  function uzDuta(sit) {
    // svislý paprsek středem zdola: plná socha = 2 průsečíky, dutá = aspoň 4 (stěna, dutina, stěna); u otvoru ve dně
    // zkusit i kousek vedle
    const o = sit.obal(), b = app.bvh, sx = (o.max[0] - o.min[0]) * 0.2;
    for (const dx of [0, sx, -sx]) {
      let p = [(o.min[0] + o.max[0]) / 2 + dx, o.min[1] - 1, (o.min[2] + o.max[2]) / 2], k = 0;
      for (let i = 0; i < 6; i++) { const w = b.paprsek(p, [0, 1, 0]); if (!w) break; k++; p = [w.bod[0], w.bod[1] + 1e-3, w.bod[2]]; }
      if (k >= 4) return true;
    }
    return false;
  }
  async function dutaSocha() {
    app.pripravSit();
    if (!app.sit.kontrola().uzavrena) return Dialog.chyba('Síť není uzavřená – nejdřív Tisk → Opravit síť (voxelový remesh), pak jde socha vydutit.');
    if (uzDuta(app.sit) && !(await Dialog.potvrd('Socha už vypadá dutá (má vnitřní stěnu). Vydutit znovu?', { ok: 'Vydutit znovu' }))) return;
    const ob = app.sit.obal(), maxT = Math.min(ob.max[0] - ob.min[0], ob.max[1] - ob.min[1], ob.max[2] - ob.min[2]) / 4;
    const t = await Dialog.zeptej('Dutá socha – tloušťka stěny v mm (ušetří materiál a čas tisku):', '2');
    if (t === null) return;
    const tl = app.cisloZ(t); if (!(tl >= 0.4)) return Dialog.chyba('Stěna musí mít aspoň 0,4 mm.');
    if (tl > maxT) return Dialog.chyba(`Stěna ${String(tl).replace('.', ',')} mm je na tuhle sochu moc silná – nejvýš ${maxT.toFixed(1).replace('.', ',')} mm, jinak by zůstala plná.`);
    const o = await Dialog.zeptej('Průměr odtokového otvoru ve dně v mm (pro pryskyřici nutný, pro FDM můžete dát 0):', '4');
    if (o === null) return;
    const d = Math.max(0, app.cisloZ(o) || 0), h = Math.min(app.sit.delkaHran(), tl / 3);
    const body = SCH.remesh.velikostMrizky(app.sit, h);
    if (body > 5e7) return Dialog.chyba(`Na tak tenkou stěnu by mřížka měla ${app.cislo(Math.round(body / 1e6))} milionů bodů – zvolte silnější stěnu.`);
    app.operaceSite('duta', { t: tl, d, h }, `Dutá socha (stěna ${String(tl).replace('.', ',')} mm)`);
  }

  const PREVISY_BARVY = [[233, 233, 230], [236, 190, 60], [214, 60, 48], [70, 120, 220]];
  document.querySelectorAll('#legendaTisk .radek-leg i').forEach((el, k) => { el.style.background = `rgb(${PREVISY_BARVY[[2, 1, 3][k]].join(',')})`; });
  function prepniPrevisy() {
    if (app.mapaVlastni) { app.mapaVlastni = null; $('legendaTisk').hidden = true; app.nastavPrep('mnPrevisy', false); zob.nastavMapu(null); return app.obnovMapu(); }
    if (app.nast.mapa) app.prikaz('mapa');      // mapa nesouměrnosti pryč
    app.mapaVlastni = sit => {
      const p = TK.previsy(sit, 45), B = new Uint8Array(sit.nV * 3);
      for (let i = 0; i < sit.nV; i++) B.set(PREVISY_BARVY[p.tridy[i]], i * 3);
      $('legTiskPodil').textContent = `${(p.podil * 100).toFixed(1).replace('.', ',')} % plochy`;
      return B;
    };
    $('legendaTisk').hidden = false; app.nastavPrep('mnPrevisy', true); app.obnovMapu();
    app.hlaska('Převisy nad 45°: červená potřebuje podpěry, žlutá je na hraně, modrá leží na podložce', 2600);
  }

  function kontrola() {
    app.pripravSit();
    const mat = $('kontrolaMaterial').value || 'pla', tl = viditelne(), radky = [];
    let V = 0, plna = 0, duta = 0;
    const o = zob.obalSceny();
    for (const t of tl) {
      const k = t.sit.kontrola(), h = TK.hmotnost(t.sit, mat, 2), p = TK.previsy(t.sit, 45);
      V += h.objem; plna += h.plna; duta += h.duta;
      radky.push(`<tr><td>${esc(t.nazev)}</td><td>${app.cislo(t.sit.zivych())}</td><td>${k.uzavrena ? '✅ uzavřená' : `⚠️ ${k.otevrene} otevř., ${k.nemanifold} nemanif.`}</td><td>${(h.objem / 1000).toFixed(1).replace('.', ',')} cm³</td><td>${(p.podil * 100).toFixed(0)} %</td></tr>`);
    }
    const r = j => (o.max[j] - o.min[j]).toFixed(1).replace('.', ',');
    $('kontrolaTelo').innerHTML = `<p>Rozměr celé sochy (tisk, Z nahoru): <b>${r(0)} × ${r(2)} × ${r(1)} mm</b> (šířka × hloubka × výška).</p>
      <table class="zkratky"><thead><tr><th>Těleso</th><th>△</th><th>Síť</th><th>Objem</th><th>Převisy</th></tr></thead><tbody>${radky.join('')}</tbody></table>
      <p>Hmotnost (${TK.MATERIALY[mat][0]}, ${String(TK.MATERIALY[mat][1]).replace('.', ',')} g/cm³): celý objem <b>${plna.toFixed(0)} g</b>,
      jako skořepina se stěnou 2 mm (bez výplně) asi <b>${duta.toFixed(0)} g</b>.${['pla', 'petg', 'abs', 'asa', 'tpu'].includes(mat) ?
      ` Při FDM tisku (stěny 1,2 mm + výplň 15 %) zhruba ${(duta * 0.6 + Math.max(0, plna - duta * 0.6) * 0.15).toFixed(0)} g.` : ''}</p>
      <p class="pozn">Neuzavřenou síť opraví <b>Topologie → Voxelový remesh</b>. Převisy nad 45° ukáže <b>Tisk → Převisy</b>.</p>`;
    if (!$('dlgKontrola').open) $('dlgKontrola').showModal();
  }
  $('kontrolaMaterial').innerHTML = Object.entries(TK.MATERIALY).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
  $('kontrolaMaterial').onchange = kontrola;

  /* ---------- soubory ---------- */
  const vstup = $('souborVstup');
  let rezimOtevreni = 'nahradit';
  function vyberSoubor(rezim) { rezimOtevreni = rezim; vstup.value = ''; vstup.click(); }
  vstup.onchange = () => { const f = vstup.files[0]; if (f) otevriSoubor(f, rezimOtevreni); };

  /** Načte soubor (STL, OBJ, 3MF, .sochar) → nahradí sochu, nebo přidá těleso. */
  async function otevriSoubor(f, rezim = 'nahradit', zPredavky = false) {
    const jm = f.name || 'model', pr = (jm.split('.').pop() || '').toLowerCase();
    try {
      const buf = await f.arrayBuffer();
      if (pr === 'sochar') {
        const p = F.nactiSochar(buf);
        const tel = p.telesa.map(t => Object.assign(app.noveTeleso(t.sit, t.nazev, t.zrc ? { stred: t.zrc.stred, osy: t.zrc.osy } : null), { viditelne: t.viditelne !== false }));
        if (rezim === 'pridat') { app.zmenaSceny('Přidat tělesa z projektu', () => { app.telesa.push(...tel); }); app.nastavTelesa(app.telesa, app.telesa.length - 1, false); }
        else { app.zmenaSceny(`Otevřít ${jm}`, () => { app.telesa = tel; }); app.nastavTelesa(tel, 0); app.generovano = null; pouzijMeta(p.meta, null); }
        app.hlaska(`Otevřeno: ${jm}`); naplanujUlozeni(); return;
      }
      let site;
      if (pr === 'stl') site = [F.nactiStl(buf)];
      else if (pr === 'obj') site = [F.nactiObj(new TextDecoder().decode(buf))];
      else if (pr === '3mf') site = await F.nacti3mf(buf);
      else if (pr === 'ply') site = [F.nactiPly(buf)];
      else if (pr === 'glb') site = [F.nactiGlb(buf)];
      else throw new Error('neznámý formát (umím STL, OBJ, 3MF, PLY, GLB a .sochar)');
      site = site.filter(x => x.tri.length);
      if (!site.length) throw new Error('soubor neobsahuje žádné trojúhelníky');
      const nazev = jm.replace(/\.[^.]+$/, '');
      // díl z jiné stránky (Dosochat) nesmí potichu nahradit rozpracovanou sochu
      if (rezim === 'nahradit' && zPredavky && app.neulozeno && !(await Dialog.potvrd(`Převzít „${nazev}“ místo rozpracované sochy? Jinak se díl přidá jako další těleso a socha zůstane (nahrazení jde vrátit přes Zpět).`, { ok: 'Nahradit sochu', zrus: 'Přidat jako těleso' }))) rezim = 'pridat';
      const naSit = x => { const n = SCH.Sit.zPoli(x.poz, x.tri); if (x.barva) n.barva.set(x.barva); return n; };
      if (site.length > 1 && pr === '3mf') {         // 3MF s víc objekty → víc těles (společné vystředění)
        const ss = site.map(naSit), o = F.sloucit(ss).obal(), c = [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2);
        const tel = ss.map((x, i) => { x.posun(-c[0], -c[1], -c[2]); x.normaly(); return app.noveTeleso(x, `${jm.replace(/\.[^.]+$/, '')} ${i + 1}`); });
        if (rezim === 'pridat') app.zmenaSceny('Přidat tělesa ze souboru', () => { app.telesa.push(...tel); });
        else { app.zmenaSceny(`Otevřít ${jm}`, () => { app.telesa = tel; }); nastavProjekt(null); app.generovano = null; }
        app.nastavTelesa(app.telesa, rezim === 'pridat' ? app.telesa.length - 1 : 0, rezim !== 'pridat');
        app.hlaska(`Načteno: ${jm} – ${tel.length} ${tel.length < 5 ? 'tělesa' : 'těles'}`, 2500);
        // CAD díly (generátory): nabídnout přípravu k sochání aspoň pro aktivní těleso
        await nabidniPripravu(app.sit, app.sit.kontrola(), zPredavky);
        return;
      }
      const s = site.length === 1 ? naSit(site[0]) : F.sloucit(site.map(naSit));
      // vystředit (X, Z) a do výšky kolem 0 – rovina zrcadlení X pak jde středem
      const o = s.obal(); s.posun(-(o.min[0] + o.max[0]) / 2, -(o.min[1] + o.max[1]) / 2, -(o.min[2] + o.max[2]) / 2); s.normaly();
      const k = s.kontrola();
      if (rezim === 'pridat') pridejTeleso(s, nazev);
      else {
        app.zmenaSceny(`Otevřít ${jm}`, () => { app.telesa = [app.noveTeleso(s, nazev)]; });     // vratné přes Zpět
        app.nastavTelesa(app.telesa, 0); nastavProjekt(null); app.generovano = null;
      }
      app.hlaska(`Načteno: ${jm} – ${app.cislo(s.nT)} trojúhelníků${k.uzavrena ? '' : ' (síť není uzavřená)'}`, 2500);
      if (k.uzavrena) najdiRovinu(true);
      await nabidniPripravu(s, k, zPredavky);
    } catch (e) { Dialog.chyba(`Soubor ${jm} nejde otevřít: ${e.message}`); }
  }
  /** Rovina souměrnosti aktivního tělesa → rámec zrcadlení. tise = jen když je model opravdu souměrný (import). */
  function najdiRovinu(tise = false) {
    app.pripravSit();
    const r = SCH.zrcadlo.najdiRovinu(app.sit, app.bvh);
    if (!r) { if (!tise) app.hlaska('Na tomhle tělese nejde rovinu hledat (je prázdné).'); return null; }
    const mm = r.odchylka.toFixed(2).replace('.', ',');
    if (tise && r.relativni > 0.006) return null;
    const t = app.aktivniT();
    app.zrc.stred = r.stred.slice(); app.zrc.osy = r.osy.map(a => a.slice());
    t.zrcStred = r.stred.slice(); t.zrcOsy = r.osy.map(a => a.slice());
    if (!app.nast.sym.x) app.prikaz('symX');
    app.obnovRovinu(); app.obnovMapu(); app.obnovStav();
    app.hlaska(r.relativni < 0.006 ? `Rovina souměrnosti nalezena (odchylka ${mm} mm) – zrcadlení X jde podle ní` : `Model není moc souměrný (odchylka ${mm} mm) – rovina nastavena podle nejlepší shody`, 3200);
    return r;
  }

  /** CAD sítě mají dlouhé úzké trojúhelníky → nabídnout přesíťování (voxelový remesh). */
  async function nabidniPripravu(s, k, zPredavky) {
    const o = s.obal(), vel = Math.max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]);
    const L = s.delkaHran(), uhel = SCH.zrcadlo.nejmensiUhel(s), h = +(Math.max(vel / 180, 0.15)).toFixed(2);
    if (k.uzavrena && uhel > 15 && L < vel / 60) return;
    const proc = !k.uzavrena ? 'Síť není uzavřená' : 'Síť má dlouhé úzké trojúhelníky (typické pro CAD)';
    if (!(await Dialog.potvrd(`${proc} – na sochání se hodí rovnoměrná síť. Připravit k sochání (voxelový remesh ${String(h).replace('.', ',')} mm, asi ${app.cislo(Math.round(2 * (vel / h) ** 2))} trojúhelníků)?`, { ok: 'Připravit k sochání', zrus: zPredavky ? 'Nechat jak je' : 'Ne' }))) return;
    app.operaceSite('remesh', { h }, 'Připraveno k sochání');
  }

  /** Z projektu: zrcadlení (patří k soše) a odkaz na Moje sochy; nástroje zůstanou podle uživatele. */
  function pouzijMeta(meta, projekt) {
    meta = meta || {};
    const n = meta.nastaveni || {};
    if (n.sym) for (const o of ['x', 'y', 'z']) if (!!n.sym[o] !== !!app.nast.sym[o]) app.prikaz('sym' + o.toUpperCase());
    if (n.radialne !== undefined && n.radialne !== (app.zrc.radialne || 0)) app.prikaz('radialne-' + n.radialne);
    if (meta.generator) app.generovano = meta.generator;
    nastavProjekt(projekt !== undefined ? projekt : (meta.projekt || null));
  }
  function nastavProjekt(p) { app.projekt = p; $('nazevProjektu').textContent = p ? '· ' + p.nazev : ''; }

  function ulozProjekt() {
    app.pripravSit();
    const buf = F.ulozSochar(projekt());
    app.stahni(new Blob([buf], { type: 'application/octet-stream' }), 'socha.sochar');
  }
  function projekt() {
    const r = app.snimekSceny();
    return { meta: { ulozeno: new Date().toISOString(), generator: app.generovano || null, projekt: app.projekt || null,
        nastaveni: { sym: app.nast.sym, radialne: app.zrc.radialne || 0, stetce: app.nast.stetce, alfa: app.nast.alfa, barva: app.nast.barva, mat: app.nast.mat } },
      telesa: r.telesa.map(t => ({ nazev: t.nazev, sit: t.sit, zrc: { stred: t.zrcStred, osy: t.zrcOsy }, viditelne: t.viditelne })) };
  }
  const site3D = () => { app.pripravSit(); return viditelne().map(t => t.sit); };

  /* ---------- předávka (gen3d/predavka.js) ---------- */
  async function doModelare() {
    if (!window.G3D || !G3D.predej) return Dialog.chyba('Předávka mezi stránkami tu není k dispozici – uložte STL a otevřete ho v Modeláři.');
    try {
      await ulozRozpracovanou();
      await G3D.predej('modelar', new Blob([F.trimf(site3D(), 'Socha')], { type: 'model/3mf' }), 'socha.3mf');
      location.href = 'modelar.html#predavka';
    } catch (e) { Dialog.chyba('Předání Modeláři selhalo: ' + e.message); }
  }
  async function prevezmiPredavku() {
    if (location.hash !== '#predavka' || !window.G3D || !G3D.prevezmi) return false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sandbox */ }
    try {
      const f = await G3D.prevezmi('sochar');
      if (!f) { Dialog.info('Předaný model už není k dispozici – stáhněte ho a otevřete přes Soubor → Otevřít.'); return false; }
      await otevriSoubor(f, 'nahradit', true);      // nahrazení je krok historie – Zpět vrátí původní sochu
      return true;
    } catch (e) { Dialog.chyba('Předaný model se nepodařilo převzít: ' + e.message); return false; }
  }

  /* ---------- automatické ukládání (IndexedDB webapp_sochar) ---------- */
  const DB = 'webapp_sochar', STORE = 'stav';
  function db() {
    return new Promise((ok, chyba) => {
      const r = indexedDB.open(DB, 2);
      r.onupgradeneeded = () => { const d = r.result; for (const s of [STORE, 'sochy', 'data']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
      r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error);
    });
  }
  async function dbOp(store, rezim, f) {
    const d = await db();
    try {
      return await new Promise((ok, chyba) => {
        const t = d.transaction(store, rezim), r = f(t.objectStore(store));
        t.oncomplete = () => ok(r && r.result);
        // plné úložiště (QuotaExceededError) ukončí transakci jen přes abort, ne error
        t.onerror = () => chyba(t.error); t.onabort = () => chyba(t.error || new Error('zápis přerušen'));
      });
    } finally { d.close(); }
  }
  /** Zápis do víc úložišť jednou transakcí (buď vše, nebo nic). zapisy = [[store, klic, hodnota]] */
  async function dbZapis(zapisy) {
    const d = await db();
    try {
      await new Promise((ok, chyba) => {
        const t = d.transaction([...new Set(zapisy.map(z => z[0]))], 'readwrite');
        for (const [st, k, v] of zapisy) v === undefined ? t.objectStore(st).delete(k) : t.objectStore(st).put(v, k);
        t.oncomplete = () => ok(); t.onerror = () => chyba(t.error); t.onabort = () => chyba(t.error || new Error('zápis přerušen'));
      });
    } finally { d.close(); }
  }

  /* ---------- Moje sochy: {id, nazev, vytvoreno, upraveno, nahled, troj, teles} + data {data, verze:[{cas, data}]} ---------- */
  const VERZI = 3;
  function nahled() {
    zob._aktualizujKameru(); zob.r.render(zob.scena, zob.kamera);
    const src = $('platno'), c = document.createElement('canvas'), w = 240, h = 180; c.width = w; c.height = h;
    const g = c.getContext('2d'), bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-deep').trim() || '#222';
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const k = Math.max(w / src.width, h / src.height); g.drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k);
    return c.toDataURL('image/jpeg', 0.82);
  }
  async function ulozDoMoje(jakoNova) {
    app.pripravSit();
    let p = jakoNova ? null : app.projekt;
    if (!p) {
      const jm = await Dialog.zeptej('Název sochy:', (app.projekt && app.projekt.nazev ? app.projekt.nazev + ' (kopie)' : app.aktivniT().nazev) || 'Socha');
      if (jm === null || !jm.trim()) return;
      p = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nazev: jm.trim().slice(0, 80), vytvoreno: Date.now() };
    }
    const predtim = app.projekt;
    try {
      app.projekt = p;                       // meta v souboru už nese odkaz
      const data = F.ulozSochar(projekt()), stare = await dbOp('data', 'readonly', st => st.get(p.id));
      const verze = stare ? [{ cas: (await dbOp('sochy', 'readonly', st => st.get(p.id)) || {}).upraveno || Date.now(), data: stare.data }, ...(stare.verze || [])].slice(0, VERZI) : [];
      const zaznam = { id: p.id, nazev: p.nazev, vytvoreno: p.vytvoreno || Date.now(), upraveno: Date.now(), nahled: nahled(),
        troj: app.telesa.reduce((x, t) => x + t.sit.zivych(), 0), teles: app.telesa.length };
      await dbZapis([['data', p.id, { data, verze }], ['sochy', p.id, zaznam]]);
    } catch (e) {
      app.projekt = predtim;
      return Dialog.chyba('Uložit do Moje sochy se nepovedlo (' + (e && e.name === 'QuotaExceededError' ? 'v prohlížeči došlo místo – smažte starší sochy' : (e && e.message || e)) + '). Stáhněte si projekt přes Soubor → Stáhnout projekt (.sochar).');
    }
    nastavProjekt(p); app.neulozeno = false;
    app.hlaska(`Uloženo do Moje sochy: ${p.nazev}`);
    naplanujUlozeni();
  }
  async function seznamMoje() {
    const vse = await dbOp('sochy', 'readonly', st => st.getAll());
    return (vse || []).sort((a, b) => b.upraveno - a.upraveno);
  }
  async function otevriMoje(id, verze = -1) {
    // výsledek běžící operace (sloučení, generátor) by jinak dopadl do právě otevřené sochy
    if (app.operace) { await Dialog.info('Ještě se počítá – sochu otevřete, až výpočet doběhne.'); return false; }
    const z = await dbOp('data', 'readonly', st => st.get(id)), m = await dbOp('sochy', 'readonly', st => st.get(id));
    if (!z || !m) return Dialog.chyba('Socha v úložišti není.');
    if (app.neulozeno && !(await Dialog.potvrd(`Otevřít „${m.nazev}“? Neuložené změny rozpracované sochy se zahodí.`, { ok: 'Otevřít' }))) return false;
    const buf = verze >= 0 ? z.verze[verze].data : z.data, p = F.nactiSochar(buf);
    const tel = p.telesa.map(t => Object.assign(app.noveTeleso(t.sit, t.nazev, t.zrc ? { stred: t.zrc.stred, osy: t.zrc.osy } : null), { viditelne: t.viditelne !== false }));
    app.hist.vycisti(); app.nastavTelesa(tel, 0); pouzijMeta(p.meta, { id: m.id, nazev: m.nazev, vytvoreno: m.vytvoreno }); app.neulozeno = verze >= 0;
    $('uvod').hidden = true;
    app.hlaska(verze >= 0 ? `Otevřena starší verze „${m.nazev}“ (${new Date(z.verze[verze].cas).toLocaleString('cs-CZ')}) – uložením se stane aktuální` : `Otevřeno: ${m.nazev}`, 2600);
    naplanujUlozeni();
    return true;
  }
  async function vykresliMoje() {
    const box = $('mojeSeznam'), vse = await seznamMoje();
    if (!vse.length) { box.innerHTML = '<div class="prazdne">Zatím tu nic není. Socha se sem uloží přes Soubor → Uložit do Moje sochy (Ctrl+S).</div>'; return; }
    const data = await Promise.all(vse.map(m => dbOp('data', 'readonly', st => st.get(m.id))));
    box.innerHTML = vse.map((m, i) => `<div class="karta${app.projekt && app.projekt.id === m.id ? ' aktualni' : ''}" data-id="${m.id}">
      <img src="${m.nahled}" alt="" data-akce="otevrit" title="Otevřít">
      <div class="info"><b>${esc(m.nazev)}</b><span>${new Date(m.upraveno).toLocaleString('cs-CZ')} · ${app.cislo(m.troj)} △${m.teles > 1 ? ` · ${m.teles} tělesa` : ''}</span></div>
      <div class="akce"><button class="tl hlavni-tl" data-akce="otevrit">Otevřít</button><button class="tl" data-akce="prejmenovat" title="Přejmenovat">✎</button>
        <button class="tl" data-akce="duplikovat" title="Duplikovat">⧉</button><button class="tl" data-akce="stahnout" title="Stáhnout .sochar">⬇️</button><button class="tl" data-akce="smazat" title="Smazat">🗑</button>
        ${data[i] && data[i].verze && data[i].verze.length ? `<select class="tl" data-akce="verze" aria-label="Starší verze"><option value="">starší verze…</option>${data[i].verze.map((v, k) => `<option value="${k}">${new Date(v.cas).toLocaleString('cs-CZ')}</option>`).join('')}</select>` : ''}</div></div>`).join('');
  }
  $('mojeSeznam').addEventListener('click', async e => {
    const el = e.target.closest('[data-akce]'); if (!el || el.tagName === 'SELECT') return;
    const id = el.closest('.karta').dataset.id, a = el.dataset.akce, m = await dbOp('sochy', 'readonly', st => st.get(id));
    if (!m) { vykresliMoje(); return Dialog.chyba('Socha v úložišti není.'); }
    if (a === 'otevrit') { if (await otevriMoje(id)) $('dlgMoje').close(); }
    else if (a === 'prejmenovat') {
      const n = await Dialog.zeptej('Nový název:', m.nazev); if (!n || !n.trim()) return;
      m.nazev = n.trim().slice(0, 80); await dbOp('sochy', 'readwrite', st => st.put(m, id));
      if (app.projekt && app.projekt.id === id) nastavProjekt(Object.assign({}, app.projekt, { nazev: m.nazev }));
      vykresliMoje();
    } else if (a === 'duplikovat') {
      const d = await dbOp('data', 'readonly', st => st.get(id)), nid = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (!d) return Dialog.chyba('Data sochy v úložišti chybí – nejde duplikovat.');
      try { await dbZapis([['data', nid, { data: d.data, verze: [] }], ['sochy', nid, Object.assign({}, m, { id: nid, nazev: m.nazev + ' (kopie)', vytvoreno: Date.now(), upraveno: Date.now() })]]); }
      catch (x) { return Dialog.chyba('Duplikovat se nepovedlo (' + (x && x.name === 'QuotaExceededError' ? 'v prohlížeči došlo místo' : (x && x.message || x)) + ').'); }
      vykresliMoje();
    } else if (a === 'stahnout') {
      const d = await dbOp('data', 'readonly', st => st.get(id));
      if (!d) return Dialog.chyba('Data sochy v úložišti chybí.');
      app.stahni(new Blob([d.data], { type: 'application/octet-stream' }), m.nazev.replace(/[\\/:*?"<>|]+/g, '_') + '.sochar');
    } else if (a === 'smazat') {
      if (!(await Dialog.potvrd(`Smazat „${m.nazev}“ i se staršími verzemi? Nejde vrátit.`, { ok: 'Smazat' }))) return;
      await dbZapis([['sochy', id, undefined], ['data', id, undefined]]);
      if (app.projekt && app.projekt.id === id) nastavProjekt(null);
      vykresliMoje();
    }
  });
  $('mojeSeznam').addEventListener('change', async e => {
    const el = e.target; if (el.dataset.akce !== 'verze' || el.value === '') return;
    if (await otevriMoje(el.closest('.karta').dataset.id, +el.value)) $('dlgMoje').close(); else el.value = '';
  });
  $('mojeZavrit').onclick = () => $('dlgMoje').close();
  async function otevriOknoMoje() { await vykresliMoje(); if (!$('dlgMoje').open) $('dlgMoje').showModal(); }
  Object.assign(app, { ulozDoMoje, seznamMoje, otevriMoje, nastavProjekt, najdiRovinu: () => najdiRovinu(false), dbOp, dbZapis });
  async function ulozRozpracovanou() {
    if (app.tah || app.operace) return naplanujUlozeni();
    cekaUlozeni = false; clearTimeout(casUlozeni);
    try {
      app.pripravSit();
      await dbZapis([[STORE, 'rozpracovana', { cas: Date.now(), data: F.ulozSochar(projekt()) }]]);
      app.ulozeno = Date.now();
    } catch (e) {
      console.warn('Sochařská dílna: rozpracovanou sochu se nepodařilo uložit', e);
      if (e && e.name === 'QuotaExceededError' && !upozornenoKvota) { upozornenoKvota = true; app.hlaska('Rozpracovanou sochu nejde uložit – v prohlížeči došlo místo (smažte staré sochy v Moje sochy).', 5000); }
    }
  }
  async function nactiRozpracovanou() {
    try {
      const d = await db();
      const z = await new Promise((ok, chyba) => { const t = d.transaction(STORE, 'readonly'), r = t.objectStore(STORE).get('rozpracovana'); r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error); });
      d.close();
      return z || null;
    } catch (e) { return null; }
  }
  let casUlozeni = 0, cekaUlozeni = false, upozornenoKvota = false;
  function naplanujUlozeni() { clearTimeout(casUlozeni); cekaUlozeni = true; casUlozeni = setTimeout(ulozRozpracovanou, 4000); }
  const puvodniPriZmene = app.hist.priZmene;
  app.hist.priZmene = () => { puvodniPriZmene(); naplanujUlozeni(); vykresliTelesa(); };
  addEventListener('pagehide', () => { if (app.hist.kroky.length) ulozRozpracovanou(); });
  // odchod ze stránky (i zavření záložky v rozcestníku): čekající uložení hned; běžící výpočet = neuložené změny
  addEventListener('beforeunload', e => {
    if (cekaUlozeni && !app.tah && !app.operace) ulozRozpracovanou();
    if (app.operace || app.tah) { e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.hist.kroky.length) ulozRozpracovanou(); });
  app.ulozRozpracovanou = ulozRozpracovanou;
  app.otevriSoubor = otevriSoubor;

  /* ---------- příkazy ---------- */
  app.pridejPrikazy({
    otevrit: () => vyberSoubor('nahradit'), pridatSoubor: () => vyberSoubor('pridat'),
    mojeSochy: () => otevriOknoMoje(), ulozitMoje: () => ulozDoMoje(false), ulozitJako: () => ulozDoMoje(true),
    najdiRovinu: () => najdiRovinu(false),
    ulozitProjekt: () => ulozProjekt(),
    export3mf: () => app.stahni(new Blob([F.trimf(site3D())], { type: 'model/3mf' }), 'socha.3mf'),
    doModelare: () => doModelare(),
    duplikovat: () => duplikuj(false), zrcadlovaKopie: () => duplikuj(true),
    sloucitRemesh: () => slouc(true), spojit: () => slouc(false),
    'pridat-koule': () => pridejTeleso(SCH.prim.koule(12, 0.5), 'Koule'),
    'pridat-krychle': () => pridejTeleso(SCH.prim.krychle(20, 3, 0.5), 'Krychle'),
    'pridat-valec': () => pridejTeleso(SCH.prim.valec(8, 30, 2, 0.5), 'Válec'),
    'pridat-torus': () => pridejTeleso(SCH.prim.torus(12, 4, 0.5), 'Torus'),
    'pridat-deska': () => pridejTeleso(SCH.prim.deska(40, 30, 5, 0.5), 'Deska'),
    rovneDno: () => rovneDno(), dutaSocha: () => dutaSocha(), previsy: () => prepniPrevisy(), kontrola: () => kontrola(),
    opravit: () => app.prikaz('remesh'),
  });
  // export STL/OBJ = všechna viditelná tělesa
  app.pridejPrikazy({
    exportStl: () => app.stahni(new Blob([F.stl(F.sloucit(site3D()))], { type: 'model/stl' }), 'socha.stl'),
    exportObj: () => { const s = F.sloucit(site3D()); app.stahni(new Blob([F.obj(s, SCH.barva.maBarvu(s))], { type: 'text/plain' }), 'socha.obj'); },
    exportPly: () => app.stahni(new Blob([F.ply(F.sloucit(site3D()))], { type: 'application/octet-stream' }), 'socha.ply'),
    exportGlb: () => app.stahni(new Blob([F.glb(site3D())], { type: 'model/gltf-binary' }), 'socha.glb'),
  });
  vykresliTelesa();

  // offline sada (sw.js SOCHAR) – i při prvním otevření stránky přímo, ne přes rozcestník
  try { if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage({ typ: 'dotahni', sada: 'sochar' })).catch(() => {}); } catch (e) { /* bez SW */ }

  /* ---------- start: předávka, nebo obnovení rozpracované sochy ---------- */
  (async () => {
    await obnovRozpracovanou(location.hash === '#predavka');
    await prevezmiPredavku();
  })();
  async function obnovRozpracovanou(tise) {
    const z = await nactiRozpracovanou();
    if (!z || !z.data || app.hist.kroky.length) return;
    try {
      const p = F.nactiSochar(z.data);
      if (!p.telesa.length) return;
      app.nastavTelesa(p.telesa.map(t => Object.assign(app.noveTeleso(t.sit, t.nazev, t.zrc ? { stred: t.zrc.stred, osy: t.zrc.osy } : null), { viditelne: t.viditelne !== false })), 0);
      pouzijMeta(p.meta);
      app.neulozeno = true;       // obnovená práce nemusí být v Moje sochy
      $('uvod').hidden = true;
      if (!tise) app.hlaska(`Obnovena rozpracovaná socha z ${new Date(z.cas).toLocaleString('cs-CZ')} (nová: Soubor → Nová socha)`, 3500);
    } catch (e) { console.warn('Rozpracovanou sochu nejde obnovit', e); }
  }
})();
