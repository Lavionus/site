/* ============================================================
   theme.js – sdílené přepínání světlého/tmavého tématu.
   Vkládá se do <head> podstránek (před jejich vlastní <style>),
   aby se téma použilo ještě před vykreslením.

   Volbu ukládá rozcestník do localStorage['webapp_theme'].
   Do iframu se změna doručí přes postMessage — událost `storage`
   se ve stejné záložce nespouští, takže by přepnutí uvnitř
   rozcestníku podstránku nikdy nezasáhlo.
   ============================================================ */
(function () {
  // <meta name="color-scheme"> platí hned od prvního vykreslení – prohlížeč tak před
  // načtením CSS nemaluje bílé plátno (záblesk při otevírání stránky v noci)
  let meta = null;

  // Seznam témat (pořadí = pořadí v nabídce rozcestníku). Barvy jsou v common.css.
  //   tmavá: data-theme=<název> (výchozí 'dark' bez atributu) – stránky, které
  //          rozlišují jen „light / ne-light“, je berou jako tmavé;
  //   světlá: data-theme="light" (platí úpravy stránek pro světlé téma)
  //          + data-paleta=<název> pro varianty ('light' bez palety).
  //   lista = barva <meta name="theme-color"> (prohlížeč na mobilu),
  //   vzorek = [pozadí, akcent] pro kolečko v nabídce,
  //   obraz = ilustrace v hlavičce rozcestníku (assets/temata/<id>.webp, lokální SD),
  //   skupina = nadpis v nabídce (SKUPINY níže); sloupec v nabídce určuje index.html.
  const TEMATA = [
    { id: 'dark',     nazev: 'Tmavé',            ikona: '🌙', svetle: false, lista: '#2d2d2d', vzorek: ['#1a1a1a', '#6aa6fd'], obraz: true, skupina: 'tmava' },
    { id: 'piskovec', nazev: 'Tmavý pískovec',   ikona: '🏜️', svetle: false, lista: '#332a22', vzorek: ['#221d18', '#dcab62'], obraz: true, skupina: 'tmava' },
    { id: 'modra',    nazev: 'Noční modrá',      ikona: '🌌', svetle: false, lista: '#222b40', vzorek: ['#151b2b', '#5ec8e5'], obraz: true, skupina: 'tmava' },
    { id: 'more',     nazev: 'Mořská hlubina',   ikona: '🌊', svetle: false, lista: '#1d302e', vzorek: ['#12201f', '#4fd1c5'], obraz: true, skupina: 'tmava' },
    { id: 'les',      nazev: 'Lesní',            ikona: '🌲', svetle: false, lista: '#253129', vzorek: ['#18201b', '#8fcf72'], obraz: true, skupina: 'tmava' },
    { id: 'svestka',  nazev: 'Levandulová',      ikona: '🪻', svetle: false, lista: '#2c2534', vzorek: ['#1d1823', '#c79bf2'], obraz: true, skupina: 'tmava' },
    { id: 'sopka',    nazev: 'Sopečná',          ikona: '🌋', svetle: false, lista: '#30231f', vzorek: ['#1f1715', '#ff8a5c'], obraz: true, skupina: 'tmava' },
    { id: 'oled',     nazev: 'Černá (OLED)',     ikona: '⚫', svetle: false, lista: '#000000', vzorek: ['#000000', '#6aa6fd'], obraz: true, skupina: 'tmava' },
    { id: 'kontrast', nazev: 'Vysoký kontrast',  ikona: '🔳', svetle: false, lista: '#000000', vzorek: ['#000000', '#ffd400'], obraz: false, skupina: 'tmava' },
    { id: 'light',    nazev: 'Světlé',           ikona: '☀️', svetle: true,  lista: '#ffffff', vzorek: ['#f2f3f5', '#2862bb'], obraz: true, skupina: 'svetla' },
    { id: 'papir',    nazev: 'Papír (sépie)',    ikona: '📜', svetle: true,  lista: '#fffaf0', vzorek: ['#f3ecdd', '#7a4e17'], obraz: true, skupina: 'svetla' },
    { id: 'mata',     nazev: 'Mátová',           ikona: '🌿', svetle: true,  lista: '#ffffff', vzorek: ['#eef6f2', '#0f6e53'], obraz: true, skupina: 'svetla' },
    { id: 'led',      nazev: 'Ledová',           ikona: '🧊', svetle: true,  lista: '#ffffff', vzorek: ['#eef3f8', '#0a6680'], obraz: true, skupina: 'svetla' },
    { id: 'sakura',   nazev: 'Třešňový květ',    ikona: '🌸', svetle: true,  lista: '#ffffff', vzorek: ['#f9eff2', '#a52b57'], obraz: true, skupina: 'svetla' },
    { id: 'kyberpunk',      nazev: 'Kyberpunk',       ikona: '🌃', svetle: false, lista: '#221a3b', vzorek: ['#140f22', '#3ee8ff'], obraz: true, skupina: 'scifi' },
    { id: 'hvezdna_lod',    nazev: 'Hvězdná loď',     ikona: '🚀', svetle: false, lista: '#1f252e', vzorek: ['#12161b', '#ff9f43'], obraz: true, skupina: 'scifi' },
    { id: 'mimozemsky',     nazev: 'Cizí planeta',    ikona: '👽', svetle: false, lista: '#1a2f2e', vzorek: ['#0f1d1c', '#ff7ad9'], obraz: true, skupina: 'scifi' },
    { id: 'draci_hrad',     nazev: 'Dračí hrad',      ikona: '🐉', svetle: false, lista: '#2b2528', vzorek: ['#1b1719', '#e6b450'], obraz: true, skupina: 'scifi' },
    { id: 'zacarovany_les', nazev: 'Začarovaný les',  ikona: '🍄', svetle: false, lista: '#1e2438', vzorek: ['#121624', '#d8f06a'], obraz: true, skupina: 'scifi' },
    { id: 'lodni_chodba',   nazev: 'Lodní chodba',    ikona: '🛸', svetle: true,  lista: '#ffffff', vzorek: ['#eef1f4', '#a3460a'], obraz: true, skupina: 'scifi' },
    { id: 'nebeska',        nazev: 'Nebeská říše',    ikona: '🏰', svetle: true,  lista: '#ffffff', vzorek: ['#f1f0fa', '#5b3fb0'], obraz: true, skupina: 'scifi' },
    { id: 'retrovlna',      nazev: 'Retrovlna',       ikona: '🌅', svetle: false, lista: '#291a48', vzorek: ['#1a1030', '#ff6fb5'], obraz: true, skupina: 'scifi' },
    { id: 'terminal',       nazev: 'Terminál',        ikona: '💻', svetle: false, lista: '#142218', vzorek: ['#0a120c', '#3dff7f'], obraz: true, skupina: 'scifi' },
    { id: 'mlhovina',       nazev: 'Mlhovina',        ikona: '🌀', svetle: false, lista: '#1e1937', vzorek: ['#120f22', '#a5b4ff'], obraz: true, skupina: 'scifi' },
    { id: 'robot',          nazev: 'Robotí továrna',  ikona: '🤖', svetle: false, lista: '#28292c', vzorek: ['#1a1b1c', '#f5b700'], obraz: true, skupina: 'scifi' },
    { id: 'mars',           nazev: 'Marsovská základna', ikona: '🪐', svetle: true, lista: '#ffffff', vzorek: ['#f6ede6', '#a03912'], obraz: true, skupina: 'scifi' },
    { id: 'solarpunk',      nazev: 'Solarpunk',       ikona: '🌱', svetle: true,  lista: '#ffffff', vzorek: ['#f2f5e8', '#3a6b0f'], obraz: true, skupina: 'scifi' },
    { id: 'retro_jantar',   nazev: 'Jantarový monitor', ikona: '🖥️', svetle: false, lista: '#1f170c', vzorek: ['#120d05', '#ffb000'], obraz: true, skupina: 'retro' },
    { id: 'retro_papir',    nazev: 'Tabelační papír', ikona: '🖨️', svetle: true,  lista: '#fffef5', vzorek: ['#f4f1e4', '#7a1010'], obraz: true, skupina: 'retro' },
    { id: 'dos',            nazev: 'Modrý DOS',       ikona: '💾', svetle: false, lista: '#0000b8', vzorek: ['#0000a0', '#00e5e5'], obraz: true, skupina: 'retro' },
    { id: 'lcd',            nazev: 'LCD displej',     ikona: '📟', svetle: true,  lista: '#d7dcc4', vzorek: ['#c5ccae', '#2c3d18'], obraz: true, skupina: 'retro' },
    { id: 'osmibit',        nazev: 'Osmibitová herna', ikona: '🕹️', svetle: false, lista: '#1a1633', vzorek: ['#0d0b1a', '#ffd23f'], obraz: true, skupina: 'retro' },
    { id: 'kancelar90',     nazev: 'Kancelář 90. let', ikona: '🗂️', svetle: true,  lista: '#000080', vzorek: ['#c3c3c3', '#000080'], obraz: true, skupina: 'retro' },
    { id: 'cssr',           nazev: 'ČSSR 80. léta',   ikona: '📻', svetle: true,  lista: '#fbf6ec', vzorek: ['#efe5d2', '#8a3407'], obraz: true, skupina: 'retro' },
    { id: 'modrotisk',      nazev: 'Modrotisk',       ikona: '📐', svetle: false, lista: '#173a70', vzorek: ['#0f2a52', '#9ee3ff'], obraz: true, skupina: 'styl' },
    { id: 'sesit',          nazev: 'Školní sešit',    ikona: '📓', svetle: true,  lista: '#ffffff', vzorek: ['#fbfbf6', '#1f3fbf'], obraz: true, skupina: 'styl' },
    { id: 'noviny',         nazev: 'Noviny',          ikona: '🗞️', svetle: true,  lista: '#fbfaf6', vzorek: ['#f1efe8', '#961616'], obraz: true, skupina: 'styl' },
    { id: 'steampunk',      nazev: 'Steampunk',       ikona: '⚙️', svetle: false, lista: '#2e2119', vzorek: ['#1e1510', '#d9a441'], obraz: true, skupina: 'styl' },
    { id: 'noir',           nazev: 'Film noir',       ikona: '🎞️', svetle: false, lista: '#202020', vzorek: ['#111111', '#e8e8e8'], obraz: true, skupina: 'styl' },
    { id: 'artdeco',        nazev: 'Art deco',        ikona: '🕰️', svetle: false, lista: '#1d1d22', vzorek: ['#0f0f12', '#d4af37'], obraz: true, skupina: 'styl' },
    { id: 'vanoce',         nazev: 'Vánoce',          ikona: '🎄', svetle: false, lista: '#1a3226', vzorek: ['#10221a', '#f0c24b'], obraz: true, skupina: 'sezona' },
    { id: 'zima',           nazev: 'Zima',            ikona: '❄️', svetle: true,  lista: '#ffffff', vzorek: ['#f2f5fa', '#34449a'], obraz: true, skupina: 'sezona' },
    { id: 'jaro',           nazev: 'Jaro',            ikona: '🌷', svetle: true,  lista: '#ffffff', vzorek: ['#f5f9ee', '#2a6827'], obraz: true, skupina: 'sezona' },
    { id: 'leto',           nazev: 'Léto',            ikona: '☀️', svetle: true,  lista: '#ffffff', vzorek: ['#fcf7e8', '#00648a'], obraz: true, skupina: 'sezona' },
    { id: 'podzim',         nazev: 'Podzim',          ikona: '🍂', svetle: true,  lista: '#ffffff', vzorek: ['#f6efe6', '#8a1f3a'], obraz: true, skupina: 'sezona' },
  ];
  const SKUPINY = { tmava: 'Tmavá', svetla: 'Světlá', scifi: 'Sci-fi a fantasy', retro: 'Retro počítače', styl: 'Papír a styl', sezona: 'Roční období' };
  const najdi = id => TEMATA.find(t => t.id === id) || TEMATA[0];

  function pouzij(tema) {
    const t = najdi(tema);
    const h = document.documentElement;
    if (t.svetle) h.dataset.theme = 'light';
    else if (t.id === 'dark') delete h.dataset.theme;
    else h.dataset.theme = t.id;
    if (t.svetle && t.id !== 'light') h.dataset.paleta = t.id;
    else delete h.dataset.paleta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      (document.head || document.documentElement).appendChild(meta);
    }
    meta.content = t.svetle ? 'light' : 'dark';
  }

  // aktuální téma podle atributů (rozcestník z toho kreslí nabídku)
  function aktualni() {
    const h = document.documentElement;
    if (h.dataset.theme === 'light') return h.dataset.paleta ? najdi(h.dataset.paleta).id : 'light';
    return h.dataset.theme ? najdi(h.dataset.theme).id : 'dark';
  }

  // Decentní obrázek tématu na pozadí plochy (common.css, html[data-pozadi]::before).
  // Výchozí zapnuto, vypíná se v nabídce témat (webapp_theme_pozadi = 'ne').
  // Atribut dává jen theme.js – stránky s vlastní paletou (bez theme.js) ho nemají.
  function pouzijPozadi(zapnuto) {
    if (zapnuto) document.documentElement.dataset.pozadi = '';
    else delete document.documentElement.dataset.pozadi;
  }

  // Automatické přepínání – volitelné, výchozí vypnuto (klíč webapp_theme_auto chybí = ručně):
  //   'system' – podle světlého/tmavého režimu zařízení (prefers-color-scheme); pro každou
  //              polovinu si pamatuje vlastní téma: webapp_theme_svetle (výchozí 'light')
  //              a webapp_theme_tmave (výchozí 'dark'),
  //   'sezona' – podle data: Vánoce 1. 12.–6. 1., zima do 20. 3., jaro do 20. 6.,
  //              léto do 22. 9., podzim do 30. 11.
  // Ruční volba (webapp_theme) zůstává uložená a vrátí se po vypnutí automatiky.
  const K_TEMA = 'webapp_theme', K_AUTO = 'webapp_theme_auto', K_SVETLE = 'webapp_theme_svetle', K_TMAVE = 'webapp_theme_tmave';
  const cti = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const zapis = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* nic */ } };
  const mqTmave = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const auto = () => { const a = cti(K_AUTO); return a === 'system' || a === 'sezona' ? a : ''; };

  function sezona(datum = new Date()) {
    const md = (datum.getMonth() + 1) * 100 + datum.getDate();   // 1. 12. = 1201
    if (md >= 1201 || md <= 106) return 'vanoce';
    if (md <= 320) return 'zima';
    if (md <= 620) return 'jaro';
    if (md <= 922) return 'leto';
    return 'podzim';
  }

  // téma, které má platit teď (podle automatiky nebo ruční volby)
  function vyber() {
    const a = auto();
    if (a === 'sezona') return sezona();
    if (a === 'system') {
      const tmave = mqTmave ? mqTmave.matches : true;
      const id = cti(tmave ? K_TMAVE : K_SVETLE);
      const t = id && TEMATA.find(x => x.id === id);
      return t && t.svetle !== tmave ? t.id : (tmave ? 'dark' : 'light');
    }
    return cti(K_TEMA);
  }

  // volba tématu uživatelem: v režimu „podle systému“ se uloží do své poloviny
  // (světlé/tmavé), v režimu „podle ročního období“ automatiku vypne
  function zvol(tema) {
    const t = najdi(tema);
    const a = auto();
    if (a === 'system') zapis(t.svetle ? K_SVETLE : K_TMAVE, t.id);
    else {
      if (a === 'sezona') zapis(K_AUTO, null);
      zapis(K_TEMA, t.id);
    }
    pouzij(vyber());
    return aktualni();
  }

  // zapnutí/vypnutí automatiky ('' | 'system' | 'sezona')
  function nastavAuto(rezim) {
    rezim = rezim === 'system' || rezim === 'sezona' ? rezim : '';
    if (rezim === 'system' && !cti(K_SVETLE) && !cti(K_TMAVE)) {
      // poprvé: současné ruční téma se stane tématem své poloviny
      const t = najdi(cti(K_TEMA));
      zapis(t.svetle ? K_SVETLE : K_TMAVE, t.id);
    }
    zapis(K_AUTO, rezim || null);
    pouzij(vyber());
    return aktualni();
  }

  window.WEBAPP_TEMATA = { seznam: TEMATA, skupiny: SKUPINY, najdi, pouzij, aktualni, pouzijPozadi, auto, nastavAuto, vyber, zvol, sezona };

  // přes file:// nebo při zablokovaném úložišti getItem vyhodí výjimku (cti ji spolkne)
  pouzij(vyber());
  pouzijPozadi(cti('webapp_theme_pozadi') !== 'ne');

  // jiná záložka nebo samostatně otevřené okno
  window.addEventListener('storage', e => {
    if ([K_TEMA, K_AUTO, K_SVETLE, K_TMAVE].includes(e.key)) pouzij(vyber());
    if (e.key === 'webapp_theme_pozadi') pouzijPozadi(e.newValue !== 'ne');
  });
  // přepnutí světlého/tmavého režimu zařízení, nový den (roční období) po návratu ke stránce
  if (mqTmave) mqTmave.addEventListener?.('change', () => { if (auto() === 'system') pouzij(vyber()); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && auto() === 'sezona') { const t = vyber(); if (t !== aktualni()) pouzij(t); }
  });

  // rozcestník ve stejné záložce (iframe)
  window.addEventListener('message', e => {
    if (e.data && typeof e.data.tema === 'string') pouzij(e.data.tema);
    if (e.data && typeof e.data.pozadi === 'boolean') pouzijPozadi(e.data.pozadi);
  });
})();

// Překlad do dalších jazyků (i18n.js) musí běžet synchronně v <head> – theme.js
// tam je skoro na všech stránkách, takže se připíše odsud a stránky se nemění.
if (document.readyState === 'loading' && !window.I18N) {
  document.write('<script src="' + new URL('i18n.js', document.currentScript.src).href + '"><\/script>');
}
