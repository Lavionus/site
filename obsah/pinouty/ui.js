/* Pinouty konektorů – rozhraní stránky. Data: PINOUTY (data.js), kresba: PINKRESBA (kresba.js). */
(function () {
  'use strict';
  var D = window.PINOUTY, K = window.PINKRESBA;
  var KLIC = 'webapp_pinouty';
  var $ = function (id) { return document.getElementById(id); };
  var T = function (s, p) {
    if (window.I18N && I18N.t) return I18N.t(s, p);
    return p ? s.replace(/\{(\w+)\}/g, function (m, k) { return p[k] == null ? m : p[k]; }) : s;
  };
  var esc = K.esc;

  var stav = { v: 1, posledni: 'rj45', varianty: {}, oblibene: [], protikus: {} };
  var vybrany = null;        // číslo zvýrazněného vývodu
  var jenOblibene = false;
  var hledano = '';

  /* ---------- uložení ---------- */
  function nacti() {
    try {
      var u = JSON.parse(localStorage.getItem(KLIC) || 'null');
      if (u && typeof u === 'object') {
        if (typeof u.posledni === 'string') stav.posledni = u.posledni;
        if (u.varianty && typeof u.varianty === 'object') stav.varianty = u.varianty;
        if (Array.isArray(u.oblibene)) stav.oblibene = u.oblibene.filter(function (id) { return !!konektor(id); });
        if (u.protikus && typeof u.protikus === 'object') stav.protikus = u.protikus;
      }
    } catch (e) { /* poškozená data – začne se načisto */ }
  }
  function uloz() {
    try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch (e) { /* plné nebo zakázané úložiště */ }
  }

  /* ---------- data ---------- */
  function konektor(id) {
    for (var i = 0; i < D.KONEKTORY.length; i++) if (D.KONEKTORY[i].id === id) return D.KONEKTORY[i];
    return null;
  }
  function varianta(kon) {
    var id = stav.varianty[kon.id];
    for (var i = 0; i < kon.varianty.length; i++) if (kon.varianty[i].id === id) return kon.varianty[i];
    return kon.varianty[0];
  }
  function tvar(kon, v) { return v.tvar || kon.tvar; }
  function protikusText(kon, v) { return v.pohled ? (v.protikus || null) : (kon.protikus || null); }
  function pohledText(kon, v) { return v.pohled || kon.pohled; }
  function zrcadleno(kon, v) { return !!(stav.protikus[kon.id] && protikusText(kon, v)); }
  // vývody varianty v pořadí čísel (přirozené řazení: A1, A2, … A12, B1 …)
  function poradi(kon, v) {
    return Object.keys(v.piny).sort(function (a, b) {
      return a.localeCompare(b, 'cs', { numeric: true });
    });
  }
  // u lišt s pojmenovanými vývody (Arduino) zachovat pořadí z kresby
  function radkyVarianty(kon, v) {
    var t = tvar(kon, v), cisel = t.piny.every(function (p) { return /^[A-Z]?\d+$/.test(p.c); });
    return cisel ? poradi(kon, v) : t.piny.map(function (p) { return p.c; });
  }
  function napisVyvodu(kon, v, c) {
    var t = tvar(kon, v);
    for (var i = 0; i < t.piny.length; i++) if (t.piny[i].c === c) return t.piny[i].n || c;
    return c;
  }

  /* ---------- hledání ---------- */
  function norm(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/−/g, '-');
  }
  // slovo dotazu v textu: krátká slova (do 3 znaků) jen na začátku slova, ať „c“ nenajde každý „konektor“
  function obsahuje(text, slovo) {
    if (slovo.length > 3) return text.indexOf(slovo) >= 0;
    return new RegExp('(^|[^a-z0-9])' + slovo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(text);
  }
  // vrátí null (neodpovídá) nebo { vyvod: {v, c, s} | null } – kde se dotaz našel
  function shoda(kon, dotaz) {
    if (!dotaz) return { vyvod: null };
    var slova = dotaz.split(/\s+/).filter(Boolean);
    var hlava = norm([kon.nazev, T(kon.nazev), kon.alias.map(function (a) { return a + ' ' + T(a); }).join(' '), kon.popis, T(kon.popis)].join(' '));
    if (slova.every(function (s) { return obsahuje(hlava, s); })) return { vyvod: null };
    for (var i = 0; i < kon.varianty.length; i++) {
      var v = kon.varianty[i], cisla = Object.keys(v.piny);
      for (var j = 0; j < cisla.length; j++) {
        var p = v.piny[cisla[j]], text = norm([p.s, T(p.s), p.p, T(p.p)].join(' '));
        if (slova.every(function (s) { return obsahuje(text, s); })) return { vyvod: { v: v.id, c: cisla[j], s: p.s } };
      }
    }
    return null;
  }

  /* ---------- seznam ---------- */
  function kresliSeznam() {
    var dotaz = norm(hledano.trim()), html = [], pocet = 0;
    D.KATEGORIE.forEach(function (kat) {
      var polozky = [];
      D.KONEKTORY.forEach(function (kon) {
        if (kon.kat !== kat.id) return;
        if (jenOblibene && stav.oblibene.indexOf(kon.id) < 0) return;
        var s = shoda(kon, dotaz);
        if (!s) return;
        pocet++;
        var hv = stav.oblibene.indexOf(kon.id) >= 0 ? '<span class="hv" aria-hidden="true">★</span>' : '';
        var pod = s.vyvod ? '<small data-i18n="ne">' + esc(T('vývod {c}: {s}', { c: s.vyvod.c, s: T(s.vyvod.s) })) + '</small>' : '';
        polozky.push('<button class="polozka" data-id="' + kon.id + '"' + (s.vyvod ? ' data-v="' + esc(s.vyvod.v) + '" data-c="' + esc(s.vyvod.c) + '"' : '') +
          (kon.id === stav.posledni ? ' aria-current="true"' : '') + '>' + hv + '<span>' + esc(kon.nazev) + '</span>' + pod + '</button>');
      });
      if (polozky.length) html.push('<h2>' + esc(kat.nazev) + '</h2>' + polozky.join(''));
    });
    if (!pocet) {
      html.push('<p class="prazdno">' + esc(jenOblibene && !dotaz
        ? 'Zatím nemáte žádný oblíbený konektor. Označíte ho hvězdičkou u názvu.'
        : 'Nic neodpovídá. Zkuste jiný název nebo signál.') + '</p>');
    }
    $('seznam').innerHTML = html.join('');
  }

  /* ---------- detail ---------- */
  function vodicHtml(d) {
    if (!d) return '';
    var b = D.barvaVodice(d);
    var pozadi = b[1] ? 'linear-gradient(90deg,' + b[0] + ' 50%,' + b[1] + ' 50%)' : b[0];
    return '<span class="vz" style="background:' + pozadi + '"></span>' + esc(d);
  }

  function svgKonektoru(kon, v, volby) {
    volby = volby || {};
    return K.svg(kon, v.piny, {
      tvar: tvar(kon, v), zrcadlit: volby.zrcadlit, vybrany: volby.vybrany, styl: volby.styl,
      barvaVodice: D.barvaVodice, preloz: T, popis: T(kon.nazev)
    });
  }

  function kresliDetail() {
    var kon = konektor(stav.posledni) || D.KONEKTORY[0], v = varianta(kon);
    stav.posledni = kon.id;
    if (vybrany && !v.piny[vybrany]) vybrany = null;
    $('nazev').textContent = kon.nazev;
    $('popis').textContent = kon.popis;

    var jeObl = stav.oblibene.indexOf(kon.id) >= 0, hv = $('hvezda');
    hv.setAttribute('aria-pressed', jeObl ? 'true' : 'false');
    hv.firstChild.nodeValue = jeObl ? '★ ' : '☆ ';
    hv.title = jeObl ? 'Odebrat z oblíbených' : 'Přidat mezi oblíbené';

    $('varianty').hidden = kon.varianty.length < 2;
    $('varianty').innerHTML = kon.varianty.map(function (x) {
      return '<button class="tl" data-varianta="' + esc(x.id) + '" aria-pressed="' + (x === v ? 'true' : 'false') + '">' + esc(x.nazev) + '</button>';
    }).join('');

    var proti = protikusText(kon, v), zrc = zrcadleno(kon, v), bp = $('btnProtikus');
    bp.disabled = !proti;
    bp.setAttribute('aria-pressed', zrc ? 'true' : 'false');
    bp.title = proti ? 'Zrcadlově: pohled na druhou polovinu spoje' : 'U tohoto konektoru se pohled na protikus neliší nebo nedává smysl';
    $('pohled').textContent = zrc ? proti : pohledText(kon, v);

    var obal = $('svgObal'), t = tvar(kon, v);
    obal.innerHTML = svgKonektoru(kon, v, { zrcadlit: zrc });
    // malé konektory zvětšit, ať jsou čísla čitelná; šířku na úzkém displeji hlídá max-width
    var svg = obal.firstElementChild, sirka = parseFloat(svg.getAttribute('width')) || 300;
    svg.removeAttribute('height');
    svg.style.width = Math.round(sirka * (t.okraj ? 1.2 : (sirka <= 260 ? 1.7 : 1.45))) + 'px';
    $('dvoji').classList.toggle('vedle', !!t.okraj || t.w <= 320);

    var typy = {};
    Object.keys(v.piny).forEach(function (c) { typy[v.piny[c].t || 'jine'] = true; });
    $('legenda').innerHTML = D.TYPY.filter(function (x) { return typy[x.id]; }).map(function (x) {
      return '<span><i class="t-' + x.id + '"></i>' + esc(x.nazev) + '</span>';
    }).join('');

    var maVodice = Object.keys(v.piny).some(function (c) { return !!v.piny[c].d; });
    $('thVodic').hidden = !maVodice;
    $('radky').innerHTML = radkyVarianty(kon, v).map(function (c) {
      var p = v.piny[c], napis = napisVyvodu(kon, v, c);
      return '<tr data-c="' + esc(c) + '"><td><button class="cip t-' + (p.t || 'jine') + '" data-i18n="ne" aria-label="' + esc(T('Vývod {c}', { c: napis })) + '">' + esc(napis) + '</button></td>' +
        '<td class="sig">' + esc(p.s) + '</td><td>' + esc(p.p) + '</td>' + (maVodice ? '<td class="vod">' + vodicHtml(p.d) + '</td>' : '') + '</tr>';
    }).join('');

    var pozn = (v.pozn || []).concat(kon.pozn || []);
    $('poznNadpis').hidden = $('pozn').hidden = !pozn.length;
    $('pozn').innerHTML = pozn.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');

    oznacVyber();
    zapisAdresu();
  }

  function oznacVyber() {
    var obal = $('svgObal');
    obal.classList.toggle('maVyber', !!vybrany);
    Array.prototype.forEach.call(obal.querySelectorAll('.pin'), function (g) {
      g.classList.toggle('vyb', g.getAttribute('data-c') === vybrany);
    });
    Array.prototype.forEach.call($('radky').children, function (tr) {
      tr.classList.toggle('vyb', tr.getAttribute('data-c') === vybrany);
    });
  }
  function vyber(c, posunout) {
    vybrany = (c === vybrany) ? null : c;
    oznacVyber();
    if (vybrany && posunout) {
      var tr = $('radky').querySelector('tr.vyb');
      if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    }
  }

  function otevri(id, idVarianty, cislo) {
    var kon = konektor(id);
    if (!kon) return false;
    stav.posledni = id;
    if (idVarianty && kon.varianty.some(function (x) { return x.id === idVarianty; })) stav.varianty[id] = idVarianty;
    vybrany = cislo || null;
    uloz();
    kresliDetail();
    kresliSeznam();
    document.body.classList.remove('seznam-otevren');
    $('btnSeznam').setAttribute('aria-pressed', 'false');
    $('detail').scrollTop = 0;
    return true;
  }

  /* ---------- adresa (#konektor/varianta) ---------- */
  function zapisAdresu() {
    var kon = konektor(stav.posledni), v = varianta(kon);
    var h = '#' + kon.id + (v !== kon.varianty[0] ? '/' + v.id : '');
    try { if (location.hash !== h) history.replaceState(null, '', h); } catch (e) { /* v některých rámcích nejde */ }
  }
  function zAdresy() {
    var h = decodeURIComponent(location.hash.replace(/^#/, '')).split('/');
    if (!h[0] || !konektor(h[0])) return false;
    stav.posledni = h[0];
    if (h[1]) stav.varianty[h[0]] = h[1];
    return true;
  }

  /* ---------- výstupy ---------- */
  function cssPromenna(jmeno) { return getComputedStyle(document.documentElement).getPropertyValue(jmeno).trim(); }
  // samostatný obrázek: světlý podklad, barvy natvrdo (soubor nemá přístup k proměnným stránky)
  function stylExportu() {
    var typ = ['nap', 'zem', 'data', 'hod', 'rid', 'audio', 'video', 'jine'].map(function (t) {
      return '.t-' + t + ' .pin-t{fill:' + (cssPromenna('--t-' + t) || '#586777') + '}';
    }).join('');
    return 'svg{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#fff}' +
      '.o-telo{fill:#dfe3e9;stroke:#59616d;stroke-width:1.5}.o-dutina{fill:#f7f8fa;stroke:#59616d}.o-kov{fill:#aab2bd;stroke:#59616d;stroke-width:1.5}' +
      '.o-cara{fill:none;stroke:#59616d;stroke-width:1.5}.o-text{font-size:10px;fill:#444}' +
      '.pin-t{stroke:#59616d;stroke-width:1.2}.pin-c{font-size:10.5px;font-weight:700;fill:#fff}.pin-c.ven{fill:#111}' +
      '.pin-s{font-size:11.5px;fill:#111}.vodic{stroke:#59616d;stroke-width:.8}' + typ +
      '.t-nc .pin-t{fill:#fff}.t-nc .pin-c{fill:#111}';
  }
  function exportSvg() {
    var kon = konektor(stav.posledni), v = varianta(kon);
    return svgKonektoru(kon, v, { zrcadlit: zrcadleno(kon, v), styl: stylExportu() });
  }
  function jmenoSouboru(pripona) {
    var kon = konektor(stav.posledni), v = varianta(kon);
    return 'pinout-' + kon.id + (kon.varianty.length > 1 ? '-' + v.id : '') + (zrcadleno(kon, v) ? '-protikus' : '') + '.' + pripona;
  }
  function stahni(blob, jmeno) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = jmeno;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function ulozSvg() {
    stahni(new Blob([exportSvg()], { type: 'image/svg+xml' }), jmenoSouboru('svg'));
  }
  function ulozPng() {
    var text = exportSvg(), m = /viewBox="([-\d. ]+)"/.exec(text), vb = m[1].split(' ').map(Number), meritko = 3;
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = Math.round(vb[2] * meritko); c.height = Math.round(vb[3] * meritko);
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) {
        if (b) stahni(b, jmenoSouboru('png')); else Dialog.chyba('Obrázek se nepodařilo vytvořit.');
      }, 'image/png');
    };
    img.onerror = function () { Dialog.chyba('Obrázek se nepodařilo vytvořit.'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
  }
  function tabulkaText() {
    var kon = konektor(stav.posledni), v = varianta(kon), radky = [];
    radky.push(T(kon.nazev) + (kon.varianty.length > 1 ? ' – ' + T(v.nazev) : ''));
    radky.push([T('Vývod'), T('Signál'), T('Popis'), T('Vodič')].join('\t'));
    radkyVarianty(kon, v).forEach(function (c) {
      var p = v.piny[c];
      radky.push([napisVyvodu(kon, v, c), T(p.s), T(p.p), p.d ? T(p.d) : ''].join('\t'));
    });
    return radky.join('\n');
  }
  function doSchranky(text, hlaska) {
    function nouzove() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) Dialog.info(hlaska); else Dialog.chyba('Kopírování se nepodařilo – prohlížeč ho nepovolil.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { Dialog.info(hlaska); }, nouzove);
    } else nouzove();
  }
  function odkaz() {
    var kon = konektor(stav.posledni), v = varianta(kon);
    var hash = kon.id + (v !== kon.varianty[0] ? '/' + v.id : '');
    // v rozcestníku ukazuje adresa nahoře na rozcestník – odkaz vede na samotnou stránku
    return location.href.replace(/#.*$/, '') + '#' + hash;
  }
  function tiskOblibenych() {
    if (!stav.oblibene.length) { Dialog.info('Nejdřív si hvězdičkou označte konektory, které chcete vytisknout.'); return; }
    var arch = $('tiskArch'), html = [];
    stav.oblibene.forEach(function (id) {
      var kon = konektor(id);
      if (!kon) return;
      var v = varianta(kon), zrc = zrcadleno(kon, v), maVodice = Object.keys(v.piny).some(function (c) { return !!v.piny[c].d; });
      html.push('<div class="list"><h2>' + esc(kon.nazev) + (kon.varianty.length > 1 ? ' – ' + esc(v.nazev) : '') + '</h2>' +
        '<p class="pohled"><b>' + esc('Pohled:') + '</b> ' + esc(zrc ? protikusText(kon, v) : pohledText(kon, v)) + '</p>' +
        '<div class="dvoji"><div>' + svgKonektoru(kon, v, { zrcadlit: zrc }) + '</div><table><thead><tr><th>' + esc('Vývod') + '</th><th>' + esc('Signál') + '</th><th>' + esc('Popis') + '</th>' +
        (maVodice ? '<th>' + esc('Vodič') + '</th>' : '') + '</tr></thead><tbody>' +
        radkyVarianty(kon, v).map(function (c) {
          var p = v.piny[c];
          return '<tr><td><span class="cip t-' + (p.t || 'jine') + '" data-i18n="ne">' + esc(napisVyvodu(kon, v, c)) + '</span></td><td class="sig">' + esc(p.s) + '</td><td>' + esc(p.p) + '</td>' +
            (maVodice ? '<td class="vod">' + vodicHtml(p.d) + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div></div>');
    });
    arch.innerHTML = html.join('');
    document.body.classList.add('tisk-arch');
    // překlad vložených textů proběhne v pozorovateli změn – tisk až po něm
    setTimeout(function () { window.print(); }, 60);
  }
  window.addEventListener('afterprint', function () {
    document.body.classList.remove('tisk-arch');
    $('tiskArch').innerHTML = '';
  });

  /* ---------- nabídka ---------- */
  function zavriNabidku() {
    $('nabVystup').hidden = true;
    $('btnVystup').setAttribute('aria-expanded', 'false');
  }
  function otevriNabidku() {
    var n = $('nabVystup'), r = $('btnVystup').getBoundingClientRect();
    n.hidden = false;
    var sirka = n.offsetWidth, vlevo = Math.max(8, Math.min(r.left, window.innerWidth - sirka - 8));
    n.style.left = vlevo + 'px';
    n.style.top = (r.bottom + 4) + 'px';
    $('btnVystup').setAttribute('aria-expanded', 'true');
    var prvni = n.querySelector('button');
    if (prvni) prvni.focus();
  }

  /* ---------- události ---------- */
  function udalosti() {
    $('seznam').addEventListener('click', function (e) {
      var b = e.target.closest('.polozka');
      if (b) otevri(b.getAttribute('data-id'), b.getAttribute('data-v'), b.getAttribute('data-c'));
    });
    $('hledat').addEventListener('input', function () {
      hledano = this.value;
      kresliSeznam();
      if (hledano.trim()) { document.body.classList.add('seznam-otevren'); $('btnSeznam').setAttribute('aria-pressed', 'true'); }
    });
    $('hledat').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var prvni = $('seznam').querySelector('.polozka');
      if (prvni) { e.preventDefault(); prvni.click(); }
    });
    $('btnSeznam').addEventListener('click', function () {
      var o = document.body.classList.toggle('seznam-otevren');
      this.setAttribute('aria-pressed', o ? 'true' : 'false');
    });
    $('btnOblibene').addEventListener('click', function () {
      jenOblibene = !jenOblibene;
      this.setAttribute('aria-pressed', jenOblibene ? 'true' : 'false');
      kresliSeznam();
      if (jenOblibene) { document.body.classList.add('seznam-otevren'); $('btnSeznam').setAttribute('aria-pressed', 'true'); }
    });
    $('btnProtikus').addEventListener('click', function () {
      var kon = konektor(stav.posledni);
      stav.protikus[kon.id] = !stav.protikus[kon.id];
      if (!stav.protikus[kon.id]) delete stav.protikus[kon.id];
      uloz(); kresliDetail();
    });
    $('hvezda').addEventListener('click', function () {
      var i = stav.oblibene.indexOf(stav.posledni);
      if (i >= 0) stav.oblibene.splice(i, 1); else stav.oblibene.push(stav.posledni);
      uloz(); kresliDetail(); kresliSeznam();
    });
    $('varianty').addEventListener('click', function (e) {
      var b = e.target.closest('[data-varianta]');
      if (!b) return;
      stav.varianty[stav.posledni] = b.getAttribute('data-varianta');
      vybrany = null;
      uloz(); kresliDetail();
      var nove = $('varianty').querySelector('[aria-pressed="true"]');
      if (nove) nove.focus();
    });
    $('svgObal').addEventListener('click', function (e) {
      var g = e.target.closest('.pin');
      if (g) vyber(g.getAttribute('data-c'), true);
    });
    $('svgObal').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var g = e.target.closest('.pin');
      if (g) { e.preventDefault(); vyber(g.getAttribute('data-c'), true); }
    });
    $('radky').addEventListener('click', function (e) {
      var tr = e.target.closest('tr');
      if (tr) vyber(tr.getAttribute('data-c'), false);
    });
    $('btnTisk').addEventListener('click', function () { window.print(); });
    $('btnVystup').addEventListener('click', function (e) {
      e.stopPropagation();
      if ($('nabVystup').hidden) otevriNabidku(); else zavriNabidku();
    });
    $('nabVystup').addEventListener('click', function (e) {
      var b = e.target.closest('[data-prikaz]');
      if (!b) return;
      var prikaz = b.getAttribute('data-prikaz');
      zavriNabidku();
      if (prikaz === 'kopirovat') doSchranky(tabulkaText(), 'Tabulka je ve schránce.');
      else if (prikaz === 'odkaz') doSchranky(odkaz(), 'Odkaz je ve schránce.');
      else if (prikaz === 'svg') ulozSvg();
      else if (prikaz === 'png') ulozPng();
      else if (prikaz === 'tiskOblibene') tiskOblibenych();
    });
    document.addEventListener('click', function (e) {
      if (!$('nabVystup').hidden && !e.target.closest('#nabVystup')) zavriNabidku();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('nabVystup').hidden) { zavriNabidku(); $('btnVystup').focus(); }
      else if (vybrany) { vybrany = null; oznacVyber(); }
    });
    window.addEventListener('resize', zavriNabidku);
    function napoveda(ukaz) {
      $('napoveda').hidden = !ukaz;
      if (ukaz) { $('detail').scrollTop = 0; $('btnNapovedaZavrit').focus(); }
    }
    $('btnNapoveda').addEventListener('click', function () { napoveda($('napoveda').hidden); });
    $('btnNapovedaZavrit').addEventListener('click', function () { napoveda(false); $('btnNapoveda').focus(); });
    window.addEventListener('hashchange', function () {
      if (zAdresy()) { vybrany = null; kresliDetail(); kresliSeznam(); }
    });
  }

  nacti();
  zAdresy();
  if (!konektor(stav.posledni)) stav.posledni = 'rj45';
  udalosti();
  kresliSeznam();
  kresliDetail();

  window.PINOUTY_UI = { otevri: otevri, stav: stav, tabulkaText: tabulkaText, exportSvg: exportSvg, shoda: shoda, norm: norm };
})();
