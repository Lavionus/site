/* ============================================================
   podpis.js – autorský podpis ve vlastním pruhu u spodní hrany.
   Vkládá se do <head> každé stránky webu (rozcestník i všechny
   podstránky), aby i samostatně otevřená stránka nesla údaj
   o autorovi.

   Podpis nepřekrývá obsah: tělu stránky se přidá spodní odsazení
   o výšku pruhu a prvky ukotvené napevno u spodní hrany okna se
   o tutéž výšku posunou (nebo zkrátí). Po úpravě se vyvolá událost
   resize, aby si plátna a knihovny (globe.gl, mapy) přepočítaly
   rozměry.

   V rámu (iframe) se nekreslí vůbec — podpis tam patří nadřazené
   stránce, jinak by byl dvakrát pod sebou. Rozlišovat podle originu
   rodiče se neosvědčilo: přes file:// a v některých prohlížečích
   přístup k rodiči selže a stránka se pak považuje za samostatnou.
   Nadřazená stránka navíc pro jistotu uklidí podpis, který si rám
   nakreslil ze starší verze v cache prohlížeče.
   ============================================================ */
(function () {
  const MAIL = 'hdm@seznam.cz';
  const DILO = 'Webové stránky';   // název díla – každý web má v kopii ten svůj
  const ROZCESTNIK = 'Rozcestník';  // popisek odkazu zpět – v každé kopii ten svůj
  const ID = 'autor-podpis';
  const VYSKA = 22;            // px – výška pruhu

  // Kořen webu = adresář, ve kterém leží tento soubor. Odtud se odvodí
  // odkaz zpět do rozcestníku, aniž by se musela počítat hloubka stránky.
  const KOREN = new URL('.', document.currentScript.src);

  // Verze (verze.js generuje tools/verze.mjs): webu do pruhu před ©, stránky vedle jejího <h1>.
  // Běží i v rámu rozcestníku (tam navíc verzi ukazují drobečky).
  function verze(hotovo) {
    let jsou = true;
    try { VERZE_WEBU; } catch { jsou = false; }   // eslint-disable-line no-undef
    if (jsou) { hotovo(); return; }
    const sc = document.createElement('script');
    sc.src = new URL('verze.js', KOREN).href;
    sc.onload = hotovo;
    document.head.appendChild(sc);
  }
  function verzeStranky() {
    const cesta = cestaStranky(), h1 = document.querySelector('h1');
    // nadpis s vlastní verzí aplikace (Správce tras v8.0) druhé číslo nedostane
    if (!cesta || !h1 || h1.querySelector('.verze-stranky') || /\bv\d/.test(h1.textContent)) return;
    const v = VERZE_STRANEK[cesta];   // eslint-disable-line no-undef
    if (!v) return;
    const el = document.createElement('small');
    el.className = 'verze-stranky';
    el.dataset.i18n = 'ne';
    el.textContent = 'v' + v[0];
    el.title = v[1];
    el.style.cssText = 'font-size:.5em;font-weight:400;opacity:.7;margin-left:.5em;vertical-align:baseline;align-self:baseline;letter-spacing:0;cursor:help';
    // hned za text nadpisu (před podtitulek nebo tlačítko v nadpisu), ne až na konec
    // (první text s písmeny – samotné emoji před názvem bývá zvlášť)
    const prvniText = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT, { acceptNode: n => /\p{L}/u.test(n.textContent) ? 1 : 3 }).nextNode();
    let za = prvniText || h1.lastChild;
    while (za && za.parentNode !== h1) za = za.parentNode;
    if (za) za.after(el); else h1.appendChild(el);
    // flex nadpis s dalšími prvky (space-between): verze zůstane u textu, zbytek odsune doprava
    if (el.nextElementSibling && /flex/.test(getComputedStyle(h1).display)) el.style.marginRight = 'auto';
    // ve flex/grid nadpisu vertical-align neplatí – spodní linku dorovnat přeměřením
    // (nulové značky na účaří textu nadpisu a verze), znovu po načtení písem
    const dorovnej = () => {
      const pruchod = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT,
        { acceptNode: n => n.textContent.trim() && !el.contains(n) ? 1 : 3 });
      const text = pruchod.nextNode();
      if (!text || !el.isConnected) return;
      const znacka = () => { const z = document.createElement('span'); z.style.cssText = 'display:inline-block;width:0;height:0'; return z; };
      const a = znacka(), b = znacka();
      text.after(a); el.appendChild(b);
      el.style.top = '0px';
      const posun = b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom;
      a.remove(); b.remove();
      if (Math.abs(posun) >= 0.5 && Math.abs(posun) < 20) el.style.top = -posun + 'px';   // větší = zalomený řádek
    };
    el.style.position = 'relative';
    dorovnej();
    if (document.fonts) document.fonts.ready.then(dorovnej);
    addEventListener('load', dorovnej, { once: true });
    const tisk = document.createElement('style');   // do tisku a PDF z okna verze nepatří
    tisk.textContent = '@media print{.verze-stranky{display:none!important}}';
    document.head.appendChild(tisk);
  }
  const poDom = f => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', f) : f();
  poDom(() => verze(() => {
    verzeStranky();
    const el = document.querySelector('#' + ID + ' .podpis-verze');
    if (el) el.textContent = VERZE_WEBU + ' · ';   // eslint-disable-line no-undef
  }));

  if (window.self !== window.top) return;   // v rámu podpis patří nadřazené stránce
  // mimo rozcestník kreslíme štítek stavu vpravo nahoře – stránky s horní lištou mu uhýbají přes `.samostatne .lista`
  const oznacSamostatne = () => document.body && document.body.classList.add('samostatne');
  if (document.body) oznacSamostatne(); else document.addEventListener('DOMContentLoaded', oznacSamostatne);

  // Štítek fáze vývoje (vývoj / beta / stable) vpravo nahoře u stránky
  // otevřené samostatně – v rozcestníku ho ukazuje hlavička. Katalog se
  // načte jako <script>, ne přes fetch: to by přes file:// selhalo.
  // Stránky, které apps.js načítají samy, ho už mají (soubor je defer,
  // běží až po jejich skriptech) – druhé načtení by shodilo `const`.
  function stitekStavu() {
    const cesta = cestaStranky();
    if (!cesta) return;
    const ukaz = () => {
      let sekce, stavy;
      try { sekce = KATALOG_SEKCE; stavy = KATALOG_STAVY; } catch { return; }   // eslint-disable-line no-undef
      let polozka = null;
      for (const s of sekce) for (const p of s.polozky) if (p.soubor === cesta) polozka = p;
      try { for (const p of KATALOG_SKRYTE) if (p.soubor === cesta) polozka = p; } catch { /* starší apps.js */ }   // eslint-disable-line no-undef
      const stav = polozka && stavy.find(s => s.id === polozka.stav);
      if (!stav || document.getElementById(ID + '-stav')) return;
      const barvy = { vyvoj: 'var(--warn, #e0a63f)', beta: 'var(--accent, #4a9eff)', stable: 'var(--ok, #4caf7d)' };
      const el = document.createElement('div');
      el.id = ID + '-stav';
      el.textContent = stav.label;
      el.title = stav.popis;
      el.style.cssText = `position:fixed;top:6px;right:8px;z-index:2147483001;
        pointer-events:none;user-select:none;
        font:700 9px/1 var(--font, -apple-system, 'Segoe UI', Roboto, sans-serif);
        letter-spacing:.05em;text-transform:uppercase;padding:2px 5px;border-radius:6px;
        border:1px solid currentColor;color:${barvy[stav.id] || 'inherit'};
        background:var(--bg, #1a1a1a);opacity:.95`;   // .9 dávalo ve světlém tématu kontrast štítku Beta jen 4,4:1
      document.body.appendChild(el);
    };
    let jeKatalog = true;
    try { KATALOG_SEKCE; } catch { jeKatalog = false; }   // eslint-disable-line no-undef
    if (jeKatalog) { ukaz(); return; }
    const sc = document.createElement('script');
    sc.src = new URL('apps.js', KOREN).href;
    sc.onload = ukaz;
    document.head.appendChild(sc);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', stitekStavu);
  else stitekStavu();

  // stránka spuštěná z plochy jako aplikace (PWA) podpis neukazuje – autora uvádí sama v sekci o aplikaci
  if (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;

  const CSS = `
:root { --podpis-vyska: ${VYSKA}px; }
#${ID} {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  height: var(--podpis-vyska);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 10px;
  font-family: var(--font, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
  font-size: 11px;
  line-height: 1;
  letter-spacing: .01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-faint, #9a9a9a);
  background: var(--bg, #1a1a1a);
  border-top: 1px solid var(--border, #333);
  z-index: 2147483000;
  pointer-events: none;   /* nikdy nepohltí kliknutí */
  user-select: none;
}
#${ID} .podpis-text {
  overflow: hidden;
  text-overflow: ellipsis;
  margin-left: auto;   /* bez odkazu drží podpis vpravo */
}
#${ID} .podpis-zpet {
  pointer-events: auto;   /* pruh sám kliknutí nepohlcuje */
  flex: none;
  color: var(--accent, #4a9eff);
  text-decoration: none;
  font-weight: 600;
}
#${ID} .podpis-zpet:hover { text-decoration: underline; }
/* na úzkém displeji ustoupí název díla, ať se vejde odkaz i autor */
@media (max-width: 480px) {
  #${ID} .podpis-dilo { display: none; }
}
@media print {
  #${ID} { position: static; border: 0; background: none; color: #444; }
  #${ID} .podpis-zpet, #${ID}-stav { display: none !important; }
}`;

  // Rozměry počítané z celé výšky okna (height: 100vh) o pruhu nevědí —
  // tělo pod nimi jen naroste a obsah zmizí pod pruhem. Proto se v CSS
  // stránky 100vh zmenší o výšku pruhu. Pravidla z cizího originu
  // (CDN) přístup k cssRules zakážou, ty se přeskočí.
  const VH = /\b100(vh|dvh|svh|lvh)\b/;
  const ROZMERY = ['height', 'min-height', 'max-height', 'top', 'bottom', 'inset'];

  // Tělo vysoké přesně 100vh se tu zmenší samo, spodní okraj pro pruh už nepotřebuje (jinak by se
  // výška pruhu odečetla dvakrát a nad pruhem zbyl prázdný proužek). Rozhoduje se v tomtéž pravidle,
  // které výšku nastavuje, takže to platí i při přepnutí přes @media.
  const TELO = /(^|[\s>])body([.:#[][^\s>+~]*)?$/;

  function zmensVCssPravidle(pravidlo) {
    const deklarace = pravidlo.style;
    if (deklarace) {
      const vyska = deklarace.getPropertyValue('height');
      if (vyska && pravidlo.selectorText && pravidlo.selectorText.split(',').some(c => TELO.test(c.trim()))) {
        deklarace.setProperty('--podpis-okraj', VH.test(vyska) ? '0px' : 'var(--podpis-vyska)', deklarace.getPropertyPriority('height'));
      }
      for (const vlastnost of ROZMERY) {
        const hodnota = deklarace.getPropertyValue(vlastnost);
        if (hodnota && VH.test(hodnota)) {
          deklarace.setProperty(vlastnost,
            hodnota.replace(/\b100(vh|dvh|svh|lvh)\b/g, 'calc(100$1 - var(--podpis-vyska))'),
            deklarace.getPropertyPriority(vlastnost));
        }
      }
    }
    // @media, @supports i vnořená pravidla; pozor: v dnešním Chrome má
    // `cssRules` (prázdné) i obyčejné pravidlo, proto se deklarace řeší vždy
    const vnorena = pravidlo.cssRules;
    if (vnorena) for (const vnorene of vnorena) zmensVCssPravidle(vnorene);
  }

  function zmensCeloobrazovkove() {
    for (const sesit of document.styleSheets) {
      let pravidla;
      try { pravidla = sesit.cssRules; } catch { continue; }   // sešit z cizího originu
      if (!pravidla) continue;
      for (const pravidlo of pravidla) zmensVCssPravidle(pravidlo);
    }
    for (const el of document.querySelectorAll('[style*="vh"]')) {
      if (el.id !== ID) zmensVCssPravidle(el);
    }
  }

  // Prvky ukotvené napevno u spodní hrany okna: pruh by je překryl.
  // Celoobrazovkové (fixed inset:0) se zkrátí, malé ovládání se posune nad pruh.
  function uhniPruhu() {
    for (const el of document.querySelectorAll('body *')) {
      if (el.id === ID) continue;
      let s;
      try { s = getComputedStyle(el); } catch { continue; }
      if (s.position !== 'fixed') continue;

      const r = el.getBoundingClientRect();
      const hornihranaPruhu = window.innerHeight - VYSKA;
      if (r.height < 1 || r.bottom <= hornihranaPruhu + 1) continue;     // do pruhu nezasahuje
      if (el.dataset.podpisUhnul) continue;

      if (s.bottom !== 'auto') {
        el.dataset.podpisUhnul = '1';
        el.style.bottom = `calc(${s.bottom} + var(--podpis-vyska))`;
      } else if (r.top <= 1) {                 // drží ho horní hrana, zkrátíme výšku
        el.dataset.podpisUhnul = '1';
        el.style.maxHeight = 'calc(100vh - var(--podpis-vyska))';
      }
    }
  }

  // Pojistka pro přechodné období: stránka v rámu může běžet ze starší verze
  // uložené v cache prohlížeče a podpis si nakreslit. Nadřazená stránka ho
  // odklidí, aby nebyl dvakrát pod sebou.
  function uklidVRamech() {
    for (const ram of document.querySelectorAll('iframe')) {
      let dokument;
      try { dokument = ram.contentDocument; } catch { continue; }   // cizí origin
      if (!dokument) continue;
      for (const cizi of dokument.querySelectorAll('#' + ID)) cizi.remove();
    }
  }

  // Odkaz zpět do rozcestníku – jen na podstránce otevřené samostatně.
  // Cesta stránky vůči kořeni webu je zároveň klíčem v katalogu aplikací,
  // takže se dá rovnou předat rozcestníku v hashi (index.html#obsah/x.html).
  function cestaStranky() {
    const koren = KOREN.href;
    const zde = location.href.split('#')[0].split('?')[0];
    if (!zde.startsWith(koren)) return null;

    let cesta;
    try { cesta = decodeURIComponent(zde.slice(koren.length)); } catch { return null; }
    // prázdná cesta i samotný index.html = rozcestník, ten odkaz na sebe nepotřebuje
    if (!cesta || cesta === 'index.html') return null;
    return cesta;
  }

  function odkazZpet() {
    const koren = KOREN.href;
    const cesta = cestaStranky();
    if (!cesta) return null;

    const a = document.createElement('a');
    a.className = 'podpis-zpet';
    a.href = koren + 'index.html#' + cesta;
    a.textContent = '← ' + ROZCESTNIK;
    a.title = 'Zpět do rozcestníku aplikací';
    return a;
  }

  function vloz() {
    if (document.getElementById(ID)) return;

    const styl = document.createElement('style');
    styl.textContent = CSS;
    document.head.appendChild(styl);

    // vlastní řádek: obsah stránky končí nad pruhem, ne pod ním
    const telo = document.body;
    const puvodni = getComputedStyle(telo).paddingBottom;
    if (getComputedStyle(telo).boxSizing !== 'border-box') telo.style.boxSizing = 'border-box';
    telo.style.paddingBottom = `calc(${puvodni} + var(--podpis-okraj, var(--podpis-vyska)))`;

    const podpis = document.createElement('div');
    podpis.id = ID;

    // Samostatně otevřená podstránka nemá kolem sebe menu rozcestníku
    // (deep-link, záložka, odkaz z dlaždice) – nabídne se návrat.
    const zpet = odkazZpet();
    if (zpet) podpis.appendChild(zpet);

    const text = document.createElement('span');
    text.className = 'podpis-text';
    const dilo = document.createElement('span');
    dilo.className = 'podpis-dilo';
    dilo.textContent = DILO + ' ';
    const verzeWebu = document.createElement('span');
    verzeWebu.className = 'podpis-verze';
    verzeWebu.dataset.i18n = 'ne';
    try { verzeWebu.textContent = VERZE_WEBU + ' · '; } catch { /* verze.js se ještě načítá */ }   // eslint-disable-line no-undef
    text.append(verzeWebu, dilo, document.createTextNode('© ' + MAIL));
    podpis.appendChild(text);

    telo.appendChild(podpis);

    zmensCeloobrazovkove();
    uhniPruhu();

    // Plátna a knihovny si po zmenšení plochy přepočítají rozměry. Až po
    // `load` — stránky, které se inicializují tam (Heritage), mají v tu chvíli
    // obsluhu resize už zaregistrovanou, ale plátno ještě nevytvořené.
    const prepocitej = () => { uhniPruhu(); uklidVRamech(); window.dispatchEvent(new Event('resize')); };
    if (document.readyState === 'complete') prepocitej();
    else window.addEventListener('load', prepocitej, { once: true });

    // rozcestník mění src rámu za běhu – uklidit po každém načtení stránky v rámu
    document.addEventListener('load', e => {
      if (e.target && e.target.tagName === 'IFRAME') uklidVRamech();
    }, true);

    let cas;
    window.addEventListener('resize', () => { clearTimeout(cas); cas = setTimeout(uhniPruhu, 200); });

    // ve fullscreenu se kreslí jen podstrom zvoleného prvku
    document.addEventListener('fullscreenchange', () => {
      const fs = document.fullscreenElement;
      const cil = (fs && fs.tagName !== 'CANVAS') ? fs : document.body;
      if (podpis.parentNode !== cil) cil.appendChild(podpis);
    });
  }

  // soubor se linkuje s defer, tělo tedy už existuje
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vloz);
  else vloz();
})();
