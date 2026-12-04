/* ============================================================
   sochar/ui_generator.js – okno generátoru tvarů: druh, styl hlavy, parametry se zámky, semínko,
   mřížka 3×3 náhledů (hrubě v hlavním vlákně), výsledek v plné hustotě ve workeru.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH, G = SCH.generator, $ = id => document.getElementById(id);
  const KLIC = 'webapp_sochar_generator';
  const dlg = $('dlgGenerator');

  let st;
  try { st = JSON.parse(localStorage.getItem(KLIC) || 'null'); } catch (e) { st = null; }
  if (!st || !G.DRUHY[st.druh]) st = { druh: 'hlava', semeno: 2026, zamky: {}, hustota: 140, param: {} };
  st.zamky = st.zamky || {}; st.param = st.param || {};
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(st)); } catch (e) { /* plné úložiště */ } };
  let varianty = [], vybrana = 0, cisloBehu = 0;

  /* ---------- náhledy: vlastní malý renderer ---------- */
  let R = null;
  function renderer() {
    if (R) return R;
    const T = THREE, r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(220, 220, false);
    const scena = new T.Scene(), kam = new T.PerspectiveCamera(30, 1, 0.1, 5000);
    const tx = new T.CanvasTexture(SCH.vyrobMatcap(SCH.MATCAPY[(SCH.app && SCH.app.nast.matcap) || 'hlina'], 128)); tx.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshMatcapMaterial({ matcap: tx }));
    scena.add(mesh);
    return R = { r, scena, kam, mesh };
  }
  function vykresli(sit, platno) {
    const T = THREE, { r, scena, kam, mesh } = renderer();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(sit.poz.slice(0, sit.nV * 3), 3));
    g.setAttribute('normal', new T.BufferAttribute(sit.nor.slice(0, sit.nV * 3), 3));
    g.setIndex(new T.BufferAttribute(sit.tri.slice(0, sit.nT * 3), 1));
    mesh.geometry.dispose(); mesh.geometry = g;
    const o = sit.obal(), c = [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2), rr = Math.hypot(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]) / 2;
    const d = rr / Math.sin(15 * Math.PI / 180) * 1.05, yaw = 0.45, pitch = 0.18;
    kam.position.set(c[0] + Math.sin(yaw) * Math.cos(pitch) * d, c[1] + Math.sin(pitch) * d, c[2] + Math.cos(yaw) * Math.cos(pitch) * d);
    kam.lookAt(c[0], c[1], c[2]); kam.near = d / 50; kam.far = d * 10; kam.updateProjectionMatrix();
    r.render(scena, kam);
    const g2 = platno.getContext('2d'); g2.clearRect(0, 0, platno.width, platno.height); g2.drawImage(r.domElement, 0, 0, platno.width, platno.height);
  }

  /* ---------- rozhraní ---------- */
  const DRUHY = G.DRUHY;
  function vykresliDruhy() {
    $('genDruhy').innerHTML = Object.entries(DRUHY).map(([id, d]) =>
      `<button data-druh="${id}" aria-pressed="${id === st.druh}" title="${d.popis}"><span class="ik" aria-hidden="true">${d.ikona}</span>${d.nazev}</button>`).join('');
    const styl = DRUHY[st.druh].parametry.find(q => q.id === 'styl');
    $('genStyly').hidden = !styl;
    if (styl) $('genStyly').innerHTML = styl.volby.map(([id, n, ik]) =>
      `<button data-styl="${id}" aria-pressed="${id === aktualni().styl}"><span class="ik" aria-hidden="true">${ik}</span>${n}</button>`).join('');
  }
  /** Doplňky hlavy: rozměry lebky z hlavy/busty vygenerované dřív (app.generovano), jinak výchozí hlava. */
  function hlavaSceny() {
    const g = SCH.app && SCH.app.generovano;
    if (!g || !g.p || !['hlava', 'busta'].includes(g.druh)) return null;
    return { velikost: g.p.velikost, lebka: +(g.p.lebka * (g.p.styl === 'stylizovana' ? 1.08 : 1)).toFixed(2), celo: g.p.celo };
  }
  function prizpusob(p) {
    const h = DRUHY[st.druh].doplnek && hlavaSceny();
    if (h) Object.assign(p, h);
    return p;
  }
  const aktualni = () => (varianty[vybrana] && varianty[vybrana].p) || Object.assign(G.vychozi(st.druh), st.param[st.druh] || {});
  const formatuj = (q, v) => q.krok >= 1 ? String(Math.round(v)) : String(+v.toFixed(2)).replace('.', ',');

  function vykresliParametry() {
    const p = aktualni(), box = $('genParam');
    box.innerHTML = DRUHY[st.druh].parametry.filter(q => q.id !== 'styl').map(q => {
      if (q.typ === 'prepinac') return `<label class="zaskrt"><input type="checkbox" data-p="${q.id}" ${p[q.id] ? 'checked' : ''}> ${q.nazev}</label>`;
      if (q.typ === 'volba') return `<div class="p"><span>${q.nazev}</span><button class="zamek" data-zamek="${q.id}" aria-pressed="${!!st.zamky[q.id]}" title="Zamknout – při 🎲 se nezmění" aria-label="Zamknout ${q.nazev}">🔒</button>
        <select class="tl" data-p="${q.id}">${q.volby.map(([v, n]) => `<option value="${v}" ${String(p[q.id]) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
      const zamek = q.nahodne === false ? '' : `<button class="zamek" data-zamek="${q.id}" aria-pressed="${!!st.zamky[q.id]}" title="Zamknout – při 🎲 se nezmění" aria-label="Zamknout ${q.nazev}">🔒</button>`;
      return `<div class="p"><span>${q.nazev} <output>${formatuj(q, p[q.id])}</output></span>${zamek}
        <input type="range" data-p="${q.id}" min="${q.min}" max="${q.max}" step="${q.krok}" value="${p[q.id]}" aria-label="${q.nazev}"></div>`;
    }).join('');
    $('genSemeno').value = varianty[vybrana] ? varianty[vybrana].semeno : st.semeno;
  }
  function vykresliMrizku() {
    $('genNahledy').innerHTML = varianty.map((v, i) =>
      `<button data-varianta="${i}" aria-pressed="${i === vybrana}" aria-label="Varianta ${i + 1}"><canvas width="220" height="220"></canvas><span class="cislo">${i + 1}</span><span class="ceka">…</span></button>`).join('');
    obnovPopis();
  }
  function obnovPopis() {
    const v = varianty[vybrana]; if (!v) return;
    const d = DRUHY[st.druh], styl = d.parametry.find(q => q.id === 'styl');
    const s = styl ? ' – ' + styl.volby.find(x => x[0] === v.p.styl)[1].toLowerCase() : '';
    const h = d.doplnek ? hlavaSceny() : null, vzdyTeleso = !!d.doplnek || st.druh === 'kridla';
    if (vzdyTeleso) $('genJakoTeleso').checked = true;
    $('genJakoTeleso').disabled = vzdyTeleso;
    const dopl = d.doplnek ? (h ? ` Rozměry převzaté z vygenerované hlavy (${h.velikost} mm) – přidá se jako těleso přímo na ni.` : ' Hlava se sochou nesouvisí – nastavte výšku hlavy a šířku lebky jako u vaší sochy; přidá se jako těleso.') : '';
    $('genPopis').textContent = `${d.nazev}${s}, semínko ${v.semeno}. ${d.soumerny ? 'Tvar je souměrný – sochejte se zapnutým zrcadlením X.' : 'Tvar není souměrný.'}${dopl}`;
  }

  /** Spočítá a vykreslí náhledy postupně (nepřeruší okno). jen = index jedné varianty, nebo všechny. */
  function nahledy(jen) {
    const beh = ++cisloBehu, seznam = jen === undefined ? varianty.map((_, i) => i) : [jen];
    const krok = () => {
      if (beh !== cisloBehu || !dlg.open || !seznam.length) return;
      const i = seznam.shift(), v = varianty[i], tl = $('genNahledy').children[i];
      if (!v || !tl) return setTimeout(krok, 0);
      tl.querySelector('.ceka').hidden = false;
      setTimeout(() => {
        if (beh !== cisloBehu) return;
        try {
          const s = G.generuj(st.druh, v.p, v.semeno, 44);
          v.troj = s.nT; vykresli(s, tl.querySelector('canvas'));
        } catch (e) { console.error(e); }
        tl.querySelector('.ceka').hidden = true;
        setTimeout(krok, 0);
      }, 0);
    };
    krok();
  }

  function noveVarianty(zaklad) {
    const p0 = prizpusob(Object.assign({}, aktualni()));
    varianty = [];
    for (let k = 0; k < 9; k++) {
      const sem = k === 0 ? zaklad : (SCH.sdf.smichej(zaklad, k) % 1000000);    // 1. varianta = přesně zadané semínko
      // parametry 1. varianty ze semínka samotného → zadáním semínka varianty jde tvar zopakovat
      varianty.push({ semeno: sem, p: G.nahodne(st.druh, sem, st.zamky, p0) });
    }
    vybrana = 0; st.semeno = zaklad; uloz();
    vykresliMrizku(); vykresliParametry(); vykresliDruhy(); nahledy();
  }
  function podobneVarianty() {
    const v = varianty[vybrana]; if (!v) return;
    const nove = [{ semeno: v.semeno, p: Object.assign({}, v.p) }];
    for (let k = 1; k < 9; k++) nove.push({ semeno: v.semeno, p: G.podobne(st.druh, v.p, v.semeno + st.semeno, k, st.zamky) });
    varianty = nove; vybrana = 0;
    vykresliMrizku(); vykresliParametry(); nahledy();
  }
  function zmenDruh(d) {
    if (!DRUHY[d]) return;
    if (varianty[vybrana]) st.param[st.druh] = varianty[vybrana].p;
    st.druh = d; uloz();
    varianty = [{ semeno: st.semeno % 1000000, p: Object.assign(G.vychozi(d), st.param[d] || {}) }];
    noveVarianty(st.semeno);
  }

  /* ---------- události ---------- */
  dlg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.druh) return zmenDruh(b.dataset.druh);
    if (b.dataset.styl) { const v = varianty[vybrana]; v.p.styl = b.dataset.styl; for (const x of varianty) x.p.styl = b.dataset.styl; vykresliDruhy(); obnovPopis(); return nahledy(); }
    if (b.dataset.varianta) { vybrana = +b.dataset.varianta; document.querySelectorAll('#genNahledy button').forEach((x, i) => x.setAttribute('aria-pressed', i === vybrana)); vykresliParametry(); vykresliDruhy(); obnovPopis(); return; }
    if (b.dataset.zamek) { const id = b.dataset.zamek; st.zamky[id] = !st.zamky[id]; b.setAttribute('aria-pressed', !!st.zamky[id]); uloz(); }
  });
  let casParam = 0;
  $('genParam').addEventListener('input', e => {
    const el = e.target, id = el.dataset.p; if (!id) return;
    const q = DRUHY[st.druh].parametry.find(x => x.id === id), v = varianty[vybrana];
    v.p[id] = el.type === 'checkbox' ? el.checked : q.typ === 'volba' ? el.value : +el.value;
    const out = el.parentElement.querySelector('output'); if (out) out.textContent = formatuj(q, v.p[id]);
    // nenáhodné parametry (velikost, přepínače) platí pro všechny varianty
    if (q.nahodne === false) for (const x of varianty) x.p[id] = v.p[id];
    clearTimeout(casParam); casParam = setTimeout(() => nahledy(q.nahodne === false ? undefined : vybrana), 200);
  });
  $('genParam').addEventListener('change', e => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  $('genNahoda').onclick = () => noveVarianty(Math.floor(Math.random() * 1e6));
  $('genPodobne').onclick = () => podobneVarianty();
  $('genSemeno').onchange = e => { const s = Math.abs(Math.floor(+e.target.value)) || 0; noveVarianty(s); };
  $('genVychozi').onclick = () => { const v = varianty[vybrana]; v.p = G.vychozi(st.druh); vykresliParametry(); vykresliDruhy(); obnovPopis(); nahledy(vybrana); };
  $('genHustota').onchange = e => { st.hustota = +e.target.value; uloz(); };
  const zavri = () => { cisloBehu++; dlg.close(); };
  $('genZavrit').onclick = zavri; $('genZrusit').onclick = zavri;
  $('genPouzit').onclick = async () => {
    const v = varianty[vybrana]; if (!v || !SCH.app) return;
    st.param[st.druh] = v.p; uloz();
    zavri();
    const app = SCH.app, d = DRUHY[st.druh], jakoTeleso = $('genJakoTeleso').checked || d.doplnek || st.druh === 'kridla';
    await app.sZamkem(async () => {
      app.hlaska(`Generuji ${d.nazev.toLowerCase()}…`, 60000);
      try {
        const s = await app.spustOperaci('generuj', { druh: st.druh, p: v.p, semeno: v.semeno, hustota: st.hustota });
        if (!s.nT || !s.kontrola().uzavrena) throw new Error('výsledek není uzavřená síť');
        // doplněk hlavy sedí v souřadnicích hlavy z generátoru → bez posunu vedle sochy
        if (jakoTeleso && app.pridejTeleso) { app.pridejTeleso(s, `${d.nazev} ${v.semeno}`, !d.doplnek); app.hlaska(`Přidáno těleso: ${d.nazev} (semínko ${v.semeno})${d.doplnek ? ' – na hlavě' : ''}`); }
        else {
          app.vymenSit(s, `Generátor: ${d.nazev} (semínko ${v.semeno})`, true);
          app.generovano = { druh: st.druh, p: v.p, semeno: v.semeno };
          if (app.nastavProjekt) app.nastavProjekt(null);       // nová socha – Ctrl+S nesmí přepsat otevřenou z Moje sochy
        }
      } catch (e) { app.skryjPrubeh(); Dialog.chyba('Generování selhalo: ' + e.message); }
    });
  };

  function otevri() {
    $('genHustota').value = String(st.hustota || 140);
    vykresliDruhy();
    if (!dlg.open) dlg.showModal();
    if (!varianty.length) noveVarianty(st.semeno); else { vykresliMrizku(); vykresliParametry(); nahledy(); }
  }
  SCH.uiGenerator = { otevri, stav: () => ({ st, varianty, vybrana }) };
})();
