/* ============================================================
   aplikace_dnes.js – sekce „📅 Dnes“ na domovské stránce (aplikace.html)

   Datum, svátek (jen v češtině) a co dnes nebo brzy čeká, z dat, která
   si stránky ukládají v tomto prohlížeči (jen čtení):
   - Hlídač termínů (webapp_terminy) a Domácí údržba (webapp_udrzba):
     položky po termínu a ty, o kterých se má podle nastavené lhůty
     upozornit – stav počítají jejich vlastní jádra;
   - Domácí odečty (webapp_odecty): měřidla bez odečtu déle, než je
     nastaveno (stejné pravidlo jako upozornění na jejich stránce).
   - Volná místa (webapp_prace_souhrn): nové nabídky k uloženým hledáním.
     Kdo si to tam zapne, tomu novou sadu MPSV stáhne i úvodní stránka.
   Jádra stránek se načítají jen tehdy, když jejich data existují.

   Jmenný kalendář: výběr z „Jmeniny v Česku“, přispěvatelé české
   Wikipedie, CC BY-SA 4.0, upraveno (stejný jako widget Jmeniny).
   Test: _test/uvod_dnes_test.js (node), _test/uvod_uprava_ui.py.
   ============================================================ */
(function (koren) {
  'use strict';
  const KALENDAR = [
  'Nový rok|Karina|Radmila|Diana|Dalimil|Tři králové|Vilma|Čestmír|Vladan|Břetislav|Bohdana|Pravoslav|Edita|Radovan|Alice|Ctirad|Drahoslav|Vladislav|Doubravka|Ilona|Běla|Slavomír|Zdeněk|Milena|Miloš|Zora|Ingrid|Otýlie|Zdislava|Robin|Marika',
  'Hynek|Nela|Blažej|Jarmila|Dobromila|Vanda|Veronika|Milada|Apolena|Mojmír|Božena|Slavěna|Věnceslav|Valentýn|Jiřina|Ljuba|Miloslava|Gizela|Patrik|Oldřich|Lenka|Petr|Svatopluk|Matěj|Liliana|Dorota|Alexandr|Lumír|Horymír',
  'Bedřich|Anežka|Kamil|Stella|Kazimír|Miroslav|Tomáš|Gabriela|Františka|Viktorie|Anděla|Řehoř|Růžena|Rut a Matylda|Ida|Elena a Herbert|Vlastimil|Eduard|Josef|Světlana|Radek|Leona|Ivona|Gabriel|Marian|Emanuel|Dita|Soňa|Taťána|Arnošt|Kvido',
  'Hugo|Erika|Richard|Ivana|Miroslava|Vendula|Heřman a Hermína|Ema|Dušan|Darja|Izabela|Julius|Aleš|Vincent|Anastázie|Irena|Rudolf|Valérie|Rostislav|Marcela|Alexandra|Evženie|Vojtěch|Jiří|Marek|Oto|Jaroslav|Vlastislav|Robert|Blahoslav',
  'Svátek práce|Zikmund|Alexej|Květoslav|Klaudie|Radoslav|Stanislav|Den vítězství|Ctibor|Blažena|Svatava|Pankrác|Servác|Bonifác|Žofie|Přemysl|Aneta|Nataša|Ivo|Zbyšek|Monika|Emil|Vladimír|Jana a Vanesa|Viola|Filip|Valdemar|Vilém|Maxmilián|Ferdinand|Kamila',
  'Laura|Jarmil|Tamara|Dalibor|Dobroslav|Norbert|Iveta a Slavoj|Medard|Stanislava|Gita|Bruno|Antonie|Antonín|Roland|Vít|Zbyněk|Adolf|Milan|Leoš|Květa|Alois|Pavla|Zdeňka|Jan|Ivan|Adriana|Ladislav|Lubomír|Petr a Pavel|Šárka',
  'Jaroslava|Patricie|Radomír|Prokop|Cyril a Metoděj|Mistr Jan Hus|Bohuslava|Nora|Drahoslava|Libuše a Amálie|Olga|Bořek|Markéta|Karolína|Jindřich|Luboš|Martina|Drahomíra|Čeněk|Ilja|Vítězslav|Magdalena|Libor|Kristýna|Jakub|Anna|Věroslav|Viktor|Marta|Bořivoj|Ignác',
  'Oskar|Gustav|Miluše|Dominik|Kristián|Oldřiška|Lada|Soběslav|Roman|Vavřinec|Zuzana|Klára|Alena|Alan|Hana|Jáchym|Petra|Helena|Ludvík|Bernard|Johana|Bohuslav|Sandra|Bartoloměj|Radim|Luděk|Otakar|Augustýn|Evelína|Vladěna|Pavlína',
  'Linda a Samuel|Adéla|Bronislav|Jindřiška|Boris|Boleslav|Regína|Mariana|Daniela|Irma|Denisa|Marie|Lubor|Radka|Jolana|Ludmila|Naděžda|Kryštof|Zita|Oleg|Matouš|Darina|Berta|Jaromír|Zlata|Andrea|Jonáš|Václav|Michal|Jeroným',
  'Igor|Olivie a Oliver|Bohumil|František|Eliška|Hanuš|Justýna|Věra|Štefan a Sára|Marina|Andrej|Marcel|Renáta|Agáta|Tereza|Havel|Hedvika|Lukáš|Michaela|Vendelín|Brigita|Sabina|Teodor|Nina|Beáta|Erik|Šarlota|Vznik ČSR|Silvie|Tadeáš|Štěpánka',
  'Felix|Tobiáš|Hubert|Karel|Miriam|Liběna|Saskie|Bohumír|Bohdan|Evžen|Martin|Benedikt|Tibor|Sáva|Leopold|Otmar|Mahulena|Romana|Alžběta|Nikola|Albert|Cecílie|Klement|Emílie|Kateřina|Artur|Xenie|René|Zina|Ondřej',
  'Iva|Blanka|Svatoslav|Barbora|Jitka|Mikuláš|Benjamín|Květoslava|Vratislav|Julie|Dana|Simona|Lucie|Lýdie|Radana|Albína|Daniel|Miloslav|Ester|Dagmar|Natálie|Šimon|Vlasta|Adam a Eva|Boží hod vánoční|Štěpán|Žaneta|Bohumila|Judita|David|Silvestr'
  ].map(m => m.split('|'));
  const DNY_BEZ_JMENA = new Set(['Nový rok', 'Tři králové', 'Svátek práce', 'Den vítězství', 'Cyril a Metoděj', 'Mistr Jan Hus', 'Vznik ČSR', 'Boží hod vánoční']);
  const MAX = 6;

  function svatek(d) {
    const j = KALENDAR[d.getMonth()][d.getDate() - 1];
    if (!j) return '';
    if (DNY_BEZ_JMENA.has(j)) return j;
    return (/ a /.test(j) ? 'svátek mají ' : 'svátek má ') + j;
  }
  const isoDne = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /* Položky z jader: [{ soubor, zdroj, ikona, nazev, stav: 'po'|'brzy', zbyva, termin, cas? , odDni? }], nejnaléhavější první */
  function terminy(J, data, dnes) {
    return J.migruj(data).ukoly.map(u => ({ u, s: J.stav(u, dnes) })).filter(x => x.s.stav === 'po' || x.s.stav === 'brzy')
      .map(({ u, s }) => ({ soubor: 'obsah/terminy.html', zdroj: 'Hlídač termínů', ikona: (J.TYP[u.typ] || {}).ikona || '📅',
        nazev: u.nazev + (u.osoba ? ' – ' + u.osoba : ''), stav: s.stav, zbyva: s.zbyva, termin: s.termin, cas: u.cas || '' }));
  }
  function udrzba(J, data, dnes) {
    return J.migruj(data).ukoly.map(u => ({ u, s: J.stav(u, dnes) })).filter(x => x.s.stav === 'po' || x.s.stav === 'brzy')
      .map(({ u, s }) => ({ soubor: 'obsah/udrzba.html', zdroj: 'Domácí údržba', ikona: '🔧', nazev: u.nazev, stav: s.stav, zbyva: s.zbyva, termin: s.termin }));
  }
  function odecty(J, data, dnes) {   // jeden řádek na objekt, ať deset měřidel nezaplní celou sekci
    const d = J.normalizuj(data), d0 = J.den(dnes), lhuta = +d.nastaveni.odecetDni || 45, vysl = [];
    d.objekty.forEach(o => {
      const pozde = [];
      d.meridla.filter(m => m.objektId === o.id && !m.archiv).forEach(m => {
        const dny = d.odecty.filter(x => x.meridloId === m.id).map(x => J.den(x.datum));
        if (!dny.length) return;
        const od = d0 - Math.max(...dny);
        if (od > lhuta) pozde.push({ m, od });
      });
      if (!pozde.length) return;
      const od = Math.max(...pozde.map(x => x.od));
      vysl.push({ soubor: 'obsah/odecty.html', zdroj: 'Domácí odečty', ikona: '🔌',
        nazev: pozde.map(x => x.m.nazev).join(', ') + (d.objekty.length > 1 ? ' – ' + o.nazev : ''), stav: 'brzy', zbyva: null, termin: null, odDni: od });
    });
    return vysl;
  }
  /* Volná místa: co přibylo k uloženým hledáním (souhrn píše obsah/prace – stránka nebo hlídač níže) */
  function prace(d) {
    const n = x => (x === 1 ? '1 nová nabídka' : x >= 2 && x <= 4 ? x + ' nové nabídky' : x + ' nových nabídek');
    return (Array.isArray(d && d.hledani) ? d.hledani : []).filter(h => h && h.pocet > 0 && h.nazev && typeof h.url === 'string')
      .map(h => ({ soubor: 'obsah/prace.html?' + h.url, zdroj: 'Volná místa', ikona: '💼', nazev: String(h.nazev), stav: 'brzy', zbyva: null, termin: null, text: n(h.pocet) }));
  }
  function serad(p) {
    const r = x => (x.stav === 'po' ? 0 : 1);
    const z = x => (x.zbyva == null ? 0 : x.zbyva);
    return [...p].sort((a, b) => r(a) - r(b) || z(a) - z(b) || a.nazev.localeCompare(b.nazev, 'cs'));
  }
  function kdy(x) {
    if (x.text) return x.text;
    if (x.odDni != null) return `odečet naposledy před ${x.odDni} dny`;
    const z = x.zbyva;
    if (z === 0) return 'dnes';
    if (z === 1) return 'zítra';
    if (z === -1) return 'včera';
    return z > 0 ? `za ${z} ${z < 5 ? 'dny' : 'dní'}` : `před ${-z} dny`;
  }

  const API = { KALENDAR, svatek, isoDne, terminy, udrzba, odecty, prace, serad, kdy };
  if (typeof module !== 'undefined') { module.exports = API; return; }

  /* ---------- stránka ---------- */
  const el = document.getElementById('dnes'), datumEl = document.getElementById('dnesDatum'), svatekEl = document.getElementById('dnesSvatek');
  if (!el) return;
  const vRozcestniku = koren.parent !== koren;
  const jazyk = () => (koren.I18N && I18N.jazyk) || 'cs';
  const ZDROJE = [
    { klic: 'webapp_terminy', skripty: ['majetek/jadro.js', 'udrzba/jadro.js', 'terminy/jadro.js'], fn: (d, t) => terminy(koren.TerminyJadro, d, t) },
    { klic: 'webapp_udrzba', skripty: ['majetek/jadro.js', 'udrzba/jadro.js'], fn: (d, t) => udrzba(koren.UdrzbaJadro, d, t) },
    { klic: 'webapp_odecty', skripty: ['odecty/jadro.js'], fn: (d, t) => odecty(koren.ODECTY_JADRO, d, t) },
    { klic: 'webapp_prace_souhrn', skripty: [], fn: d => prace(d), tise: true },
  ];
  const nactene = new Map();
  function skript(src) {
    if (!nactene.has(src)) nactene.set(src, new Promise((ok, chyba) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok;
      s.onerror = () => { nactene.delete(src); s.remove(); chyba(new Error(src)); };
      document.head.appendChild(s);
    }));
    return nactene.get(src);
  }
  const span = (trida, text, neprekladat) => {
    const s = document.createElement('span');
    s.className = trida; s.textContent = text;
    if (neprekladat) s.dataset.i18n = 'ne';
    return s;
  };
  function odkaz(soubor, trida) {
    const a = document.createElement('a');
    a.className = trida; a.href = '../index.html#' + soubor; a.target = '_top';
    a.addEventListener('click', e => {
      if (vRozcestniku) { e.preventDefault(); koren.parent.postMessage({ otevri: soubor }, '*'); }
    });
    return a;
  }
  function radek(x) {
    const a = odkaz(x.soubor, 'dnes-polozka' + (x.stav === 'po' ? ' po' : ''));
    const text = span('dnes-text', '');
    const meta = span('dnes-meta', '');
    meta.append(span('dnes-kdy', kdy(x)));
    if (x.termin) {
      const [r, m, d] = x.termin.split('-').map(Number);
      meta.append(span('', ' ' + new Date(r, m - 1, d).toLocaleDateString(jazyk(), { day: 'numeric', month: 'numeric' }) + (x.cas ? ' ' + x.cas : ''), true));
    }
    meta.append(' · ', span('', x.zdroj));
    text.append(span('dnes-nazev', x.nazev, true), meta);
    a.append(span('dnes-ikona', x.ikona, true), text);
    return a;
  }

  let seq = 0, vykresleno = '';
  async function vykresli() {
    const s = ++seq, ted = new Date(), dnes = isoDne(ted);
    datumEl.textContent = ted.toLocaleDateString(jazyk(), { weekday: 'long', day: 'numeric', month: 'long' });
    svatekEl.textContent = jazyk() === 'cs' ? ' · ' + svatek(ted) : '';
    let polozky = [], maData = false;
    for (const z of ZDROJE) {
      let data = null;
      try { data = JSON.parse(localStorage.getItem(z.klic)); } catch (e) { /* poškozená data řeší jejich stránka */ }
      if (!data) continue;
      if (!z.tise) maData = true;
      try {
        for (const src of z.skripty) await skript(src);
        polozky.push(...z.fn(data, dnes));
      } catch (e) { console.warn('Dnes:', z.klic, e); }
    }
    if (s !== seq) return;   // mezitím začalo novější vykreslení
    vykresleno = dnes;
    polozky = serad(polozky);
    el.replaceChildren(...polozky.slice(0, MAX).map(radek));
    if (polozky.length > MAX) {
      const zbytek = polozky.slice(MAX);
      const a = odkaz(zbytek[0].soubor, 'dnes-polozka dnes-dalsi');
      a.append(span('', `a další: ${zbytek.length}`));
      el.append(a);
    }
    if (!polozky.length) {
      el.append(span('prazdne', maData ? 'Nic nečeká – žádný termín, údržba ani odečet.'
        : 'Tady se připomenou termíny z Hlídače termínů, Domácí údržby a Domácích odečtů.'));
    }
  }
  koren.addEventListener('storage', e => { if (!e.key || ZDROJE.some(z => z.klic === e.key)) vykresli(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) vykresli(); });
  setInterval(() => { if (!document.hidden && isoDne(new Date()) !== vykresleno) vykresli(); }, 60000);   // po půlnoci nový den
  vykresli();

  /* Hlídání volných míst (volba „Hlídat i z úvodní stránky“ ve Volných místech, výchozí vypnuto): dotaz na novou
     sadu nejvýš jednou za půl hodiny, stažení a spočítání ve Workeru. */
  let hlida = false;
  async function hlidejPraci() {
    if (hlida || document.hidden) return;
    let moje = null;
    try { moje = JSON.parse(localStorage.getItem('webapp_prace_moje')); } catch (e) { /* nic */ }
    if (!moje || moje.hlidat !== true || !Array.isArray(moje.hledani) || !moje.hledani.length) return;
    hlida = true;
    try {
      await skript('prace/uloziste.js'); await skript('prace/obnova.js');
      const stav = await koren.PRACE_ULOZISTE.cti('stav');
      const nova = await koren.PRACE_OBNOVA.obnov({ mam: stav && stav.verze, moje });
      if (nova && nova.souhrn) { localStorage.setItem('webapp_prace_souhrn', JSON.stringify(nova.souhrn)); vykresli(); }
    } catch (e) { console.warn('Volná místa – hlídání:', e.message); } finally { hlida = false; }
  }
  setTimeout(hlidejPraci, 6000);   // až po načtení úvodu
  document.addEventListener('visibilitychange', hlidejPraci);
  setInterval(hlidejPraci, 1800000);
})(typeof window !== 'undefined' ? window : globalThis);
