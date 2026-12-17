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
  //   skupina = nadpis v nabídce (SKUPINY níže).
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
  ];
  const SKUPINY = { tmava: 'Tmavá', svetla: 'Světlá', scifi: 'Sci-fi a fantasy' };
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

  window.WEBAPP_TEMATA = { seznam: TEMATA, skupiny: SKUPINY, najdi, pouzij, aktualni, pouzijPozadi };

  // přes file:// nebo při zablokovaném úložišti getItem vyhodí výjimku
  try { pouzij(localStorage.getItem('webapp_theme')); }
  catch { pouzij(null); }
  try { pouzijPozadi(localStorage.getItem('webapp_theme_pozadi') !== 'ne'); }
  catch { pouzijPozadi(true); }

  // jiná záložka nebo samostatně otevřené okno
  window.addEventListener('storage', e => {
    if (e.key === 'webapp_theme') pouzij(e.newValue);
    if (e.key === 'webapp_theme_pozadi') pouzijPozadi(e.newValue !== 'ne');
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
