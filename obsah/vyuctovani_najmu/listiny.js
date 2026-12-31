/* ============================================================
   vyuctovani_najmu/listiny.js – další listiny k tisku (HTML text, bez DOM):
   upominka, predpis (měsíční platby), zvyseni (návrh / oznámení),
   protokol (předání bytu), dan (podklad), porovnani (roky vedle sebe).
   ============================================================ */
(function (koren) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = uzel ? require('./jadro.js') : koren.VYUCTOVANI, L = uzel ? require('./dokument.js') : koren.VYUCTOVANI_LIST, A = uzel ? require('./agenda.js') : koren.VYUCTOVANI_AGENDA;
  const e = L.escHtml, { kc, cz, datumCz, soucet, hal, DATA } = J;
  const bytNajmu = (p, n) => p.byty.find(b => b.id === n.bytId) || { nazev: '', plocha: 0 };
  const strany = (p, n, popis) => L.strany(p, n, p.dum.adresa, popis).replace('Poskytovatel služeb (pronajímatel)', 'Pronajímatel').replace('Příjemce služeb (nájemce)', 'Nájemce');
  const podpis = (p, d) => L.podpis(p, d).replace('podpis poskytovatele služeb', 'podpis pronajímatele');
  const hlava = (p, nazev, pod, tr) => `<article class="list ${tr || ''}">${L.razitko(p)}<header><h1>${nazev}</h1><p class="podtitul">${pod}</p></header>`;
  const qrBlok = L.qrBlok;
  const STUPNE = { 1: 'Upomínka', 2: 'Druhá upomínka', 3: 'Výzva k zaplacení před podáním žaloby' };
  const poradiSlovy = { 1: 'první', 2: 'druhá', 3: 'výzva před žalobou' };

  /** d = řádek z agenda.dluhy; o = {stupen, dnes, lhuta (dnů), uroky} */
  function castkaUpominky(d, o) { return d.dluh + (o.uroky ? d.urok + d.urokPozdni : 0); }
  function upominka(p, d, o, qr) {
    const n = d.najem, byt = bytNajmu(p, n), celkem = castkaUpominky(d, o), do_ = J.pridejDny(o.dnes, o.lhuta), pl = L.platba(p.pronajimatel.ucet, celkem, n.vs, 'Dluh najem ' + byt.nazev, p.pronajimatel.jmeno, do_);
    const pozdni = o.uroky ? d.ucet.polozky.filter(q => q.urok.zPozdnich > 0 && !q.dluh) : [];
    let h = hlava(p, STUPNE[o.stupen], `${e(byt.nazev)}, ${e(p.dum.adresa)}`) + strany(p, n, e(byt.nazev));
    h += `<p>${o.stupen === 1 ? 'Podle naší evidence jste do dnešního dne neuhradili tyto splatné platby z nájmu:' : 'Přes předchozí upozornění evidujeme ke dnešnímu dni tyto nezaplacené splatné platby z nájmu:'}</p>`;
    h += `<table class="tab"><thead><tr><th>Za co</th><th>Splatné</th><th class="c">Předepsáno</th><th class="c">Zaplaceno</th><th class="c">Dluh</th>${o.uroky ? '<th class="c">Úrok z prodlení</th>' : ''}</tr></thead><tbody>` +
      d.poSplatnosti.map(q => `<tr><td>${e(q.kod === 'mesic' ? 'Nájemné a zálohy, ' + q.nazev : q.nazev)}</td><td>${datumCz(q.splatnost)}</td><td class="c">${kc(q.N + q.Z - q.doVyuctovani)}</td><td class="c">${kc(q.zapN + q.zapZ)}</td><td class="c">${kc(q.dluh)}</td>${o.uroky ? `<td class="c">${q.bezUroku || q.urok.chybiSazba ? '–' : kc(q.urok.zDluhu + q.urok.zPozdnich)}</td>` : ''}</tr>`).join('') +
      pozdni.map(q => `<tr><td>${e('Pozdě zaplaceno, ' + q.nazev)}</td><td>${datumCz(q.splatnost)}</td><td class="c">${kc(q.N + q.Z)}</td><td class="c">${kc(q.zapN + q.zapZ)}</td><td class="c">${kc(0)}</td><td class="c">${kc(q.urok.zPozdnich)}</td></tr>`).join('') +
      `</tbody><tfoot><tr class="soucet"><td colspan="4">Celkem</td><td class="c">${kc(d.dluh)}</td>${o.uroky ? `<td class="c">${kc(d.urok + d.urokPozdni)}</td>` : ''}</tr></tfoot></table>`;
    h += `<div class="vysledek ned"><div class="vysl-text"><div class="nad">K zaplacení do ${datumCz(do_)}</div><div class="castka">${kc(celkem)}</div>${p.pronajimatel.ucet ? `<p>Účet: <b>${e(p.pronajimatel.ucet)}</b>${n.vs ? '<br>Variabilní symbol: <b>' + e(n.vs) + '</b>' : ''}</p>` : ''}</div>${qrBlok(p, pl, qr)}</div>`;
    if (o.uroky) { const s = [...new Set([...d.poSplatnosti, ...pozdni].map(q => q.urok.sazba).filter(x => x != null))].sort((a, b) => a - b); h += `<p class="pozn">Úrok z prodlení ${s.length ? cz(s[0]) + (s.length > 1 ? ' až ' + cz(s[s.length - 1]) : '') + ' % ročně' : ''} podle § 1970 občanského zákoníku a § 2 nařízení vlády č. 351/2013 Sb. (repo sazba ČNB k prvnímu dni pololetí, v němž prodlení začalo, zvýšená o 8 procentních bodů) je vypočtený ke dni ${datumCz(o.dnes)}. Platby jsou započteny nejdřív na jistinu.</p>`; }
    if (o.stupen === 3) h += '<p>Nebude-li dluh v uvedené lhůtě zaplacen, může pronajímatel své nároky uplatnit u soudu. Tato výzva je výzvou k plnění podle § 142a občanského soudního řádu.</p>';
    else h += '<p>Pokud jste platbu mezitím odeslali, považujte tento dopis za bezpředmětný. Nemůžete-li zaplatit celou částku najednou, ozvěte se prosím, domluvíme se na splátkách.</p>';
    return h + podpis(p, o.dnes) + '</article>';
  }
  function upominkaText(p, d, o) {
    const n = d.najem;
    return `Dobrý den,\n\n${o.stupen === 1 ? 'podle mé evidence mi ke dni ' + datumCz(o.dnes) + ' chybí tyto platby z nájmu' : 'přes předchozí upozornění mi ke dni ' + datumCz(o.dnes) + ' stále chybí tyto platby z nájmu'} (${bytNajmu(p, n).nazev}, ${p.dum.adresa}):\n\n` +
      d.poSplatnosti.map(q => `• ${q.nazev}, splatné ${datumCz(q.splatnost)}: ${kc(q.dluh)}`).join('\n') + (o.uroky && d.urok + d.urokPozdni ? `\n• úrok z prodlení ke dni ${datumCz(o.dnes)}: ${kc(d.urok + d.urokPozdni)}` : '') +
      `\n\nCelkem: ${kc(castkaUpominky(d, o))}\nProsím o zaplacení do ${datumCz(J.pridejDny(o.dnes, o.lhuta))}${p.pronajimatel.ucet ? ' na účet ' + p.pronajimatel.ucet + (n.vs ? ', variabilní symbol ' + n.vs : '') : ''}.\n\n` +
      (o.stupen === 3 ? 'Nebude-li dluh zaplacen, mohu ho uplatnit u soudu. Jde o výzvu k plnění podle § 142a občanského soudního řádu.' : 'Pokud jste platbu mezitím odeslali, berte tuto zprávu za bezpředmětnou.') + `\n\nS pozdravem\n${p.pronajimatel.jmeno}${p.pronajimatel.kontakt ? '\n' + p.pronajimatel.kontakt : ''}`;
  }

  /** Předpis měsíčních plateb platný od měsíce ym. */
  function predpis(p, n, ym, qr) {
    const s = J.sazbyMesice(p, n, ym), byt = bytNajmu(p, n), poSl = J.rozdel(s.zalohy, p.sluzby.map(x => hal(n.zalohy[x.id]))), celkem = s.najemne + s.zalohy, pl = L.platba(p.pronajimatel.ucet, celkem, n.vs, 'Najem ' + byt.nazev, p.pronajimatel.jmeno);
    return hlava(p, 'Předpis měsíčních plateb', `platný od ${datumCz(ym + '-01')}`) + strany(p, n, `${e(byt.nazev)}${byt.plocha ? ', podlahová plocha ' + cz(+byt.plocha) + ' m²' : ''}`) +
      `<table class="tab"><thead><tr><th>Platba</th><th class="c">Měsíčně</th></tr></thead><tbody><tr><td>Nájemné</td><td class="c">${kc(s.najemne)}</td></tr>${s.zalohy ? (poSl ? p.sluzby.map((x, i) => (poSl[i] ? `<tr><td>Záloha: ${e(x.nazev)}</td><td class="c">${kc(poSl[i])}</td></tr>` : '')).join('') : `<tr><td>Zálohy na služby</td><td class="c">${kc(s.zalohy)}</td></tr>`) : ''}</tbody><tfoot><tr class="soucet"><td>Celkem měsíčně</td><td class="c">${kc(celkem)}</td></tr></tfoot></table>` +
      `<div class="vysledek"><div class="vysl-text"><div class="nad">Každý měsíc nejpozději do ${p.evidence.den}. dne</div><div class="castka">${kc(celkem)}</div>${p.pronajimatel.ucet ? `<p>Účet: <b>${e(p.pronajimatel.ucet)}</b>${n.vs ? '<br>Variabilní symbol: <b>' + e(n.vs) + '</b>' : ''}</p>` : ''}</div>${qrBlok(p, pl, qr)}</div><p class="pozn">Zálohy na služby se po skončení zúčtovacího období vyúčtují podle skutečných nákladů (§ 7 zákona č. 67/2013 Sb.).</p>` + podpis(p, '') + '</article>';
  }

  /** z = výsledek agenda.zvyseni */
  function zvyseni(p, n, z) {
    const byt = bytNajmu(p, n), Z = n.zvyseni, navrh = z.zpusob !== 'dolozka';
    let h = hlava(p, navrh ? 'Návrh na zvýšení nájemného' : 'Oznámení o zvýšení nájemného', `${e(byt.nazev)}, ${e(p.dum.adresa)}`) + strany(p, n, n.od ? 'nájem od ' + datumCz(n.od) : '');
    const tab = r => `<table class="tab"><tbody>${r.filter(Boolean).map(x => `<tr${x[2] ? ' class="soucet"' : ''}><td>${x[0]}</td><td class="c">${x[1]}</td></tr>`).join('')}</tbody></table>`;
    if (z.zpusob === 'navrh') {
      h += `<p>Podle § 2249 občanského zákoníku navrhuji zvýšení nájemného za užívání uvedeného bytu:</p>` + tab([['Současné měsíční nájemné', kc(z.ted)], ['Navržené měsíční nájemné', `<b>${kc(z.nove)}</b>`, 1], ['Zvýšení', kc(z.nove - z.ted) + ' (' + cz(z.pct, 1) + ' %)'], ['Poprvé za měsíc', J.mesicCz(z.od.slice(0, 7))]]);
      h += `<h3>Splnění zákonných podmínek</h3><ul class="body"><li>Nájemné před třemi lety (nebo na začátku kratšího nájmu) bylo ${kc(z.zaklad)}. Všechna zvýšení za poslední tři roky včetně tohoto činí ${cz((z.nove - z.zaklad) / z.zaklad * 100, 1)} %, zákon dovoluje nejvýš 20 %.</li>` +
        (J.jeDatum(Z.posledni) ? `<li>Nájemné bylo naposledy zvýšeno ${datumCz(Z.posledni)}, od té doby uplynulo aspoň 12 měsíců.</li>` : '<li>V posledních 12 měsících nebylo nájemné zvýšeno.</li>') +
        `<li>Navržené nájemné nepřevyšuje srovnatelné nájemné obvyklé v daném místě ${z.srovnani.od ? '(rozpětí ' + kc(z.srovnani.od) + ' až ' + kc(z.srovnani.do) + ')' : '(' + kc(z.obvykle) + ' podle přiloženého posudku znalce)'}.</li></ul>`;
      if (z.srovnani.od) h += `<h3>Srovnatelná nájemné</h3><table class="tab"><thead><tr><th>Byt (místo, velikost, vybavení)</th><th class="c">Měsíčně</th></tr></thead><tbody>${Z.vzorky.filter(x => hal(x.castka) > 0).map(x => `<tr><td>${e(x.popis) || '………………………………'}</td><td class="c">${kc(hal(x.castka))}</td></tr>`).join('')}</tbody></table><p class="pozn">Zjištěno podle § 3 odst. 1 písm. b) a § 6 nařízení vlády č. 453/2013 Sb.${z.srovnani.vyrazeno ? ' Z ' + z.srovnani.n + ' hodnot je na obou okrajích vyřazena šestina.' : ''} Podklady jsou přiložené.</p>`;
      h += `<p><b>Jak odpovědět.</b> Souhlasíte-li, plaťte nové nájemné od třetího kalendářního měsíce po dojití tohoto návrhu. Souhlas prosím sdělte písemně do dvou měsíců od dojití návrhu. Nedohodneme-li se, mám právo v dalších třech měsících navrhnout, aby výši nájemného určil soud (§ 2249 odst. 3 občanského zákoníku).</p>`;
    } else if (z.zpusob === 'stavba') {
      h += `<p>Podle § 2250 občanského zákoníku navrhuji zvýšení nájemného z důvodu stavebních úprav, které trvale zlepšují užitnou hodnotu bytu nebo podmínky bydlení v domě, anebo trvale šetří energii či vodu:</p>${Z.stavbaPopis ? '<p>' + L.nl(Z.stavbaPopis) + '</p>' : ''}` +
        tab([['Náklady na úpravy připadající na byt', kc(hal(Z.stavba))], ['Roční zvýšení nejvýš ' + cz(z.stavbaPct) + ' % nákladů', kc(Math.floor(hal(Z.stavba) * z.stavbaPct / 100 + 1e-6))], ['Současné měsíční nájemné', kc(z.ted)], ['Navržené měsíční nájemné', `<b>${kc(z.nove)}</b>`, 1], ['Od', datumCz(z.od)]]) +
        (z.stavbaPct === DATA.STAVBA.dohoda ? '<p>Zvýšení do 10 % ročně vyžaduje dohodu. Souhlasí-li nájemci alespoň dvou třetin bytů v domě, platí i pro ostatní.</p>' : '');
    } else {
      h += `<p>Na základě ujednání o každoročním zvyšování nájemného${Z.dolozka ? ' (' + e(Z.dolozka) + ')' : ' ve smlouvě (………………)'} a § 2248 občanského zákoníku oznamuji zvýšení nájemného o míru inflace:</p>` +
        tab([['Průměrná roční míra inflace za rok ' + z.rok, cz(z.inflace) + ' %'], ['Dosavadní měsíční nájemné', kc(z.ted)], ['Nové měsíční nájemné', `<b>${kc(z.nove)}</b>`, 1], ['Od', datumCz(z.od)]]) + '<p class="pozn">Míru inflace vyhlašuje Český statistický úřad (csu.gov.cz).</p>';
    }
    h += podpis(p, '');
    if (navrh) h += `<div class="souhlas"><h3>Vyjádření nájemce</h3><p>☐ Souhlasím s navrženým zvýšením nájemného. &emsp; ☐ Nesouhlasím.</p><div class="podpis"><div>……………………… dne ………………………</div><div class="cara">${e(n.jmeno)}<br><small>podpis nájemce</small></div></div></div>`;
    return h + '</article>';
  }

  const STAVY = { ok: 'v pořádku', opotrebeni: 'běžné opotřebení', vada: 'vada nebo poškození' };
  function protokol(p, n, druh) {
    const q = n.predani[druh], jine = druh === 'vraceni' ? n.predani.prevzeti : null, byt = bytNajmu(p, n), prevz = druh === 'prevzeti';
    const drive = m => { const x = jine && jine.meridla.find(y => y.nazev === m.nazev && y.cislo === m.cislo); return x && x.stav != null ? x.stav : null; };
    const M = q.meridla.filter(m => m.nazev || m.stav != null), rozdil = !prevz && M.some(m => drive(m) != null);
    return hlava(p, prevz ? 'Protokol o předání bytu nájemci' : 'Protokol o vrácení bytu', `${e(byt.nazev)}, ${e(p.dum.adresa)}${q.datum ? ' · ' + datumCz(q.datum) : ''}`) + strany(p, n, `${byt.plocha ? 'podlahová plocha ' + cz(+byt.plocha) + ' m²' : ''}`) +
      `<h3>Stavy měřidel</h3><table class="tab"><thead><tr><th>Měřidlo</th><th>Výrobní číslo</th>${rozdil ? '<th class="c">Při převzetí</th>' : ''}<th class="c">Stav</th>${rozdil ? '<th class="c">Spotřeba</th>' : ''}</tr></thead><tbody>${M.map(m => { const d = drive(m); return `<tr><td>${e(m.nazev)}</td><td>${e(m.cislo) || '……………………'}</td>${rozdil ? `<td class="c">${d == null ? '–' : cz(d, 3)}</td>` : ''}<td class="c">${m.stav == null ? '……………' : cz(m.stav, 3)} ${e(m.jednotka)}</td>${rozdil ? `<td class="c">${d == null || m.stav == null ? '–' : cz(m.stav - d, 3) + ' ' + e(m.jednotka)}</td>` : ''}</tr>`; }).join('')}</tbody></table>` +
      `<h3>Stav bytu a vybavení</h3><table class="tab"><thead><tr><th>Co</th><th>Stav</th><th>Popis, závady, inventární poznámka</th></tr></thead><tbody>${q.veci.filter(x => x.co).map(x => `<tr><td>${e(x.co)}</td><td>${STAVY[x.stav]}</td><td>${e(x.popis)}</td></tr>`).join('')}</tbody></table>` +
      `<p><b>Klíče:</b> ${e(q.klice) || '……………………………………………'}</p>${q.osoby ? `<p><b>Přítomni:</b> ${e(q.osoby)}</p>` : ''}${q.poznamka ? `<p><b>Další ujednání:</b><br>${L.nl(q.poznamka)}</p>` : ''}` +
      (prevz ? '<p class="pozn">Byt je zpřístupněn, jakmile nájemce dostal klíče a nic mu nebrání v přístupu (§ 2242 odst. 1 občanského zákoníku).</p>' : '<p class="pozn">Nájemce odevzdává byt ve stavu, v jakém ho převzal, s přihlédnutím k běžnému opotřebení (§ 2293 odst. 1 občanského zákoníku). Byt je odevzdán, jakmile pronajímatel dostane klíče a nic mu nebrání v přístupu (§ 2292).</p>') +
      `<p>Protokol je sepsán ve dvou vyhotoveních, každá strana má jedno.</p><div class="podpis dva"><div class="cara">${e(p.pronajimatel.jmeno)}<br><small>pronajímatel</small></div><div class="cara">${e(n.jmeno)}<br><small>nájemce</small></div></div></article>`;
  }

  function dan(p, d) {
    const kr = A.naKoruny, P = p.pronajimatel;
    return hlava(p, 'Příjmy z nájmu za rok ' + d.rok, 'podklad pro přiznání k dani z příjmů fyzických osob, § 9 zákona č. 586/1992 Sb.') + `<p><b>${e(P.jmeno)}</b>${P.adresa ? ', ' + e(P.adresa) : ''}</p>` +
      `<table class="tab"><thead><tr><th>Dům</th><th>Nájemce</th><th class="c">Přijaté nájemné</th><th class="c">Zálohy na služby (nezahrnují se)</th></tr></thead><tbody>${d.radky.map(r => `<tr><td>${e(r.projekt.nazev)}</td><td>${e(r.najem.jmeno)}${r.odhad ? ' <small>(odhad podle předpisu)</small>' : ''}</td><td class="c">${kc(r.najemne)}</td><td class="c">${r.odhad ? '–' : kc(r.sluzby)}</td></tr>`).join('')}${d.dalsi ? `<tr><td colspan="2">Další příjmy z nájmu</td><td class="c">${kc(d.dalsi)}</td><td></td></tr>` : ''}</tbody><tfoot><tr class="soucet"><td colspan="2">Celkem</td><td class="c">${kc(d.prijmy)}</td><td class="c">${kc(d.sluzby)}</td></tr></tfoot></table>` +
      `<h3>Dvě možnosti výdajů</h3><table class="tab"><thead><tr><th>Řádek přílohy č. 2</th><th class="c">Výdaje 30 %</th><th class="c">Skutečné výdaje</th></tr></thead><tbody><tr><td>201 Příjmy podle § 9</td><td class="c">${cz(kr(d.prijmy))} Kč</td><td class="c">${cz(kr(d.prijmy))} Kč</td></tr><tr><td>202 Výdaje podle § 9</td><td class="c">${cz(kr(d.pausal))} Kč</td><td class="c">${cz(kr(d.skut))} Kč</td></tr><tr class="soucet"><td>203 Rozdíl</td><td class="c">${cz(kr(d.prijmy) - kr(d.pausal))} Kč</td><td class="c">${cz(kr(d.prijmy) - kr(d.skut))} Kč</td></tr></tbody></table>` +
      (d.vydaje.length ? `<h3>Zapsané výdaje</h3><table class="tab"><thead><tr><th>Datum</th><th>Výdaj</th><th>Dům</th><th class="c">Částka</th></tr></thead><tbody>${d.vydaje.map(x => `<tr><td>${datumCz(x.datum)}</td><td>${e(x.popis)}</td><td>${e(x.projekt.nazev)}</td><td class="c">${kc(x.castka)}</td></tr>`).join('')}</tbody></table>` : '') +
      (d.dluhy.length ? `<h3>Nezaplacené nájemné k 31. 12. ${d.rok}</h3><table class="tab"><tbody>${d.dluhy.map(x => `<tr><td>${e(x.projekt.nazev)}</td><td>${e(x.najem.jmeno)}</td><td class="c">${kc(x.castka)}</td></tr>`).join('')}</tbody></table>` : '') +
      `<p class="pozn">Rozhoduje den přijetí platby. Zálohy na služby, které se po roce vyúčtují, nejsou příjmem a platby za tyto služby nejsou výdajem (pokyn GFŘ-D-59, k § 9 bod 3). Výdaje 30 % nejvýš ${cz(DATA.DAN.strop)} Kč (§ 9 odst. 4). Přehled nenahrazuje daňového poradce.${d.upozorneni.length ? '<br>' + d.upozorneni.map(e).join('<br>') : ''}</p></article>`;
  }

  function porovnani(p, q) {
    const R = q.roky, zmena = (a, b) => (a > 0 && b != null ? Math.abs(b / a - 1) < .0005 ? 'beze změny' : (b >= a ? '+' : '−') + cz(Math.abs((b - a) / a * 100), 1) + ' %' : '–'), bunky = f => R.map((r, i) => `<td class="c">${kc(f(r), true)}${i ? `<br><small>${zmena(f(R[i - 1]) / R[i - 1].dnu, f(r) / r.dnu)}</small>` : ''}</td>`).join('');
    return hlava(p, 'Porovnání let', e(p.dum.adresa || p.nazev), R.length > 4 ? 'sirka' : '') + `<table class="tab"><thead><tr><th>Kč</th>${R.map(r => `<th class="c">${L.obdobi(r.projekt)}</th>`).join('')}</tr></thead><tbody>${q.sluzby.map(s => `<tr><td>${e(s.nazev)}</td>${bunky(r => (r.sluzby[s.klic] || { castka: 0 }).castka)}</tr>`).join('')}<tr class="soucet"><td>Služby celkem</td>${bunky(r => r.naklad)}</tr>${q.byty.map(b => `<tr><td>${e(b.nazev)}</td>${bunky(r => r.byty[b.klic] || 0)}</tr>`).join('')}<tr class="soucet"><td>Předepsané nájemné</td>${bunky(r => r.najemne)}</tr><tr><td>Obsazenost bytů</td>${R.map(r => `<td class="c">${cz(r.obsazeno, 1)} %</td>`).join('')}</tr></tbody></table><p class="pozn">Změna v procentech je proti předchozímu období a přepočtená na stejně dlouhou dobu.</p></article>`;
  }

  const api = { STUPNE, poradiSlovy, STAVY, castkaUpominky, upominka, upominkaText, predpis, zvyseni, protokol, dan, porovnani };
  if (uzel) module.exports = api; else koren.VYUCTOVANI_LISTINY = api;
})(typeof window !== 'undefined' ? window : globalThis);
