/* Když zhasne – listy k tisku: plán na lednici, kartičky do peněženky, seznam co dokoupit. */
(function () {
  'use strict';
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const linka = s => s ? e(s) : '<i class="linka"></i>';
  const TISNOVE = [['112', 'tísňová linka'], ['150', 'hasiči'], ['155', 'záchranka'], ['158', 'policie']];

  function plan(r, p) {
    const Z = ZHASNE, d = r.d, k = Z.kroky(d), dis = Z.DISTRIBUTORI[d.distributor], lidi = p.kontakty.filter(x => x.jmeno || x.tel);
    while (lidi.length < 4) lidi.push({ jmeno: '', tel: '' });
    const krok = x => `<li><b>${e(x.co)}</b> ${e(x.proc)}</li>`;
    const vecny = [['Hlavní jistič', p.jistic], ['Uzávěr vody', p.uzVoda], ['Uzávěr plynu', p.uzPlyn], ['Zásoby a svítilny', p.zasoby], ['EAN odběrného místa', p.ean]];
    return `<section class="list plan"><header><h1>Když nejde proud</h1><p>${e(dis.nazev)} – poruchy zdarma a nepřetržitě <b>${dis.tel}</b></p></header>
      <div class="dvasl"><div>
        <h2>Hned</h2><ol>${k.filter(x => x.od < .5 && x.id !== 'uhelnaty').map(krok).join('')}</ol>
        <h2>Během pár hodin</h2><ol>${k.filter(x => x.od >= .5 || x.id === 'uhelnaty').map(krok).join('')}</ol>
      </div><div>
        <h2>Sejdeme se</h2><p class="radek">${linka(p.sraz1)}</p><p class="radek"><small>Když se nedostaneme domů:</small><br>${linka(p.sraz2)}</p>
        <h2>Komu volat</h2><table>${lidi.map(x => `<tr><td>${linka(x.jmeno)}</td><td class="cislo">${linka(x.tel)}</td></tr>`).join('')}${TISNOVE.map(([c, n]) => `<tr><td>${n}</td><td class="cislo"><b>${c}</b></td></tr>`).join('')}</table>
        <h2>Kde co je</h2><table>${vecny.map(([n, h]) => `<tr><td>${n}</td><td>${linka(h)}</td></tr>`).join('')}</table>
        ${p.zdravi ? `<h2>Zdraví</h2><p>${e(p.zdravi)}</p>` : ''}
        <h2>Lednice po 4 hodinách</h2><p><b>Ještě v pořádku:</b> ${Z.POTRAVINY.filter(x => x[2]).map(x => e(x[1].charAt(0).toLowerCase() + x[1].slice(1))).join(', ')}.</p><p><b>Teplé už vyhodit:</b> ${Z.POTRAVINY.filter(x => !x[2]).map(x => e(x[1].charAt(0).toLowerCase() + x[1].slice(1))).join(', ')}.</p>
      </div></div>
      <footer>Mrazák vydrží zavřený asi ${Z.hod(Z.mrazakVydrz(Object.assign({}, d, { aZavreno: true })))}. Když výpadek trvá přes ${r.nahrada} hodin, jde žádat distributora o náhradu, a to do 60 dnů.</footer></section>`;
  }
  function karty(r, p) {
    const Z = ZHASNE, dis = Z.DISTRIBUTORI[r.d.distributor], lidi = p.kontakty.filter(x => x.jmeno || x.tel).slice(0, 5), n = Math.min(10, Math.max(2, Z.lidi(r.d)));
    while (lidi.length < 4) lidi.push({ jmeno: '', tel: '' });
    const karta = `<div class="karticka"><h2>Kdyby nešel proud ani telefony</h2><p><b>Sejdeme se:</b> ${linka(p.sraz1)}</p><p><b>Nebo:</b> ${linka(p.sraz2)}</p>
      <table>${lidi.map(x => `<tr><td>${linka(x.jmeno)}</td><td class="cislo">${linka(x.tel)}</td></tr>`).join('')}</table><footer>112 tíseň · 155 záchranka · 150 hasiči<br>Porucha elektřiny ${dis.tel}</footer></div>`;
    return `<section class="list karty">${karta.repeat(n)}</section>`;
  }
  function nakup(r) {
    const Z = ZHASNE, ch = Z.chybi(r), za = Z.zadarmo(r.d), li = x => `<li><i class="ctverec"></i><div><b>${e(x.co)}</b><br>${e(x.proc)}</div></li>`;
    return `<section class="list nakup"><header><h1>Aby nás výpadek nezaskočil</h1><p>${Z.lidi(r.d)} ${Z.sklon(Z.lidi(r.d), 'člověk', 'lidé', 'lidí')}, cíl ${Z.dobaCile(r.d)}</p></header>
      <h2>Dokoupit a zařídit</h2><ul>${ch.map(li).join('') || '<li><div>Nic, zásoby na cíl stačí.</div></li>'}</ul><h2>Zadarmo, stačí odpoledne</h2><ul>${za.map(li).join('')}</ul></section>`;
  }
  window.ZHASNE_TISK = { plan, karty, nakup, e };
})();
