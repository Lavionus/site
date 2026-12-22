/* Volná místa – 📊 Přehled trhu nad právě vyfiltrovanými nabídkami (počítá PRACE_JADRO.prehled). */
(function () {
  'use strict';
  const J = window.PRACE_JADRO;
  const NEJVIC = 12;

  function vykresli(el, app) {
    const { meta, esc } = app, P = J.prehled(app.vysledek, meta), kc = n => J.kc(n);
    if (!P.pocet) { el.innerHTML = '<div class="prazdne">Nic neodpovídá filtrům.</div>'; return; }
    const pasmo = p => p.od === 0 ? 'do ' + kc(p.do) + ' Kč' : p.do === Infinity ? kc(p.od) + ' Kč a víc' : kc(p.od) + '–' + kc(p.do) + ' Kč';

    const akce = [];
    /* Tabulka s pruhy: název (klik = filtr) + pruh podle počtu, počet nabídek, medián mzdy. */
    function graf(titulek, radky, nazev, filtr) {
      radky = radky.slice(0, NEJVIC);
      if (!radky.length) return '';
      const max = Math.max(...radky.map(r => r.pocet));
      return `<section class="graf"><h3>${titulek}</h3><table><thead><tr><th scope="col"></th><th scope="col" class="c-n">nabídek</th><th scope="col" class="c-m">medián Kč</th></tr></thead><tbody>` +
        radky.map(r => {
          const n = esc(nazev(r.k)), popis = `${n}: ${kc(r.pocet)} nabídek, ${kc(r.mist)} míst${r.median ? ', medián ' + kc(r.median) + ' Kč' : ''}`;
          const i = filtr ? akce.push(() => filtr(r.k)) - 1 : -1;
          return `<tr title="${popis}"><td>${filtr ? `<button class="odkaz" data-akce="${i}">${n}</button>` : `<span class="odkaz" style="cursor:default">${n}</span>`}<span class="pruh" style="width:${(r.pocet / max * 100).toFixed(1)}%"></span></td><td>${kc(r.pocet)}</td><td>${r.median ? kc(r.median) : '–'}</td></tr>`;
        }).join('') + '</tbody></table></section>';
    }
    const nastav = zmena => { Object.assign(app.F, zmena); app.prepocti(); };
    const maxP = Math.max(1, ...P.pasma.map(p => p.pocet));
    el.innerHTML = `<p class="napoveda-mala">Počítá se z ${kc(P.pocet)} nabídek, které odpovídají filtrům. Klepnutím na řádek filtr zpřesníte.</p>
      <div class="dlazdice">
        <div><span>Nabídek</span><b>${kc(P.pocet)}</b><small>${kc(P.mist)} volných míst</small></div>
        <div><span>Medián mzdy</span><b>${P.sMzdou >= 5 ? kc(P.median) + ' Kč' : '–'}</b><small>polovina nabídek je níž, polovina výš</small></div>
        <div><span>Střední polovina nabídek</span><b>${P.sMzdou >= 5 ? kc(P.q1) + '–' + kc(P.q3) : '–'}</b><small>Kč hrubého měsíčně</small></div>
      </div>
      <div class="grafy">
        <section class="graf"><h3>Nabízená mzda</h3><table><tbody>${P.pasma.map(p => `<tr title="${pasmo(p)}: ${kc(p.pocet)} nabídek"><td>${pasmo(p)}<span class="pruh" style="width:${(p.pocet / maxP * 100).toFixed(1)}%;${p.pocet ? '' : 'visibility:hidden'}"></span></td><td class="c-n">${kc(p.pocet)}</td></tr>`).join('')}</tbody></table></section>
        ${app.F.kraj ? graf('Okresy', P.okresy, k => meta.okresy[k] ? meta.okresy[k][0] : k, k => nastav({ okres: String(k) })) : graf('Kraje', P.kraje, k => meta.kraje[k] || k, k => nastav({ kraj: String(k) }))}
        ${graf('Obory', P.obory, k => meta.obory[k], k => nastav({ obor: k }))}
        ${graf('Nejčastější profese', P.profese, k => meta.isco[k] || k, k => nastav({ isco: k }))}
        ${graf('Nejžádanější dovednosti', P.dovednosti, k => meta.dovednosti[k], null)}
        ${graf('Požadované jazyky', P.jazyky, k => meta.jazyky[k], null)}
        ${graf('Kdo nejvíc nabírá', P.firmy, k => k, k => nastav({ q: k.replace(/[,"„“]/g, ' ').replace(/(^|\s)-/g, ' ').trim() }))}
      </div>
      <p class="napoveda-mala">Mzda je hrubá, u rozpětí jeho střed, jen u nabídek na plný úvazek (${kc(P.sMzdou)}). Hodinová se přepočítává na měsíc. Medián se ukazuje od pěti nabídek. Nabídka ve víc krajích nebo oborech se počítá v každém z nich. Jde o místa hlášená úřadu práce, ne o celý trh.</p>`;
    el.querySelectorAll('[data-akce]').forEach(b => { b.onclick = () => akce[b.dataset.akce](); });
  }

  window.PRACE_PREHLED = { vykresli };
})();
