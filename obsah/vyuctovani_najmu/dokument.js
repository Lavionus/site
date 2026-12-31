/* ============================================================
   vyuctovani_najmu/dokument.js – listiny k tisku jako HTML text (bez DOM).
   vyuctovani(p, v, ucet, qr) = vyúčtování pro nájemce,
   jistota(p, najem, k, dnes, qr) = vyúčtování jistoty (kauce),
   prehled(p, v) = rozdělení celého domu pro pronajímatele,
   text(p, v, ucet) = znění do e-mailu.
   qr = funkce (řetězec SPAYD) → SVG text, nebo null.
   ============================================================ */
(function (koren) {
  'use strict';
  const J = typeof module !== 'undefined' && module.exports ? require('./jadro.js') : koren.VYUCTOVANI;
  const QR = typeof module !== 'undefined' && module.exports ? require('../qr_platba/jadro.js') : koren.QRPlatba;
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { kc, cz, datumCz, soucet, hal } = J;
  const nl = s => e(s).replace(/\n/g, '<br>');
  const obdobi = p => datumCz(p.obdobi.od) + ' – ' + datumCz(p.obdobi.do);
  const usekText = u => datumCz(J.iso(u.od)) + ' – ' + datumCz(J.iso(u.do - 1));

  /** Údaje platby nedoplatku → {spayd, chyba} (chyba = proč QR není). */
  function platba(ucet, castka, vs, zprava, prijemce, splatnost) {
    if (!ucet) return { chyba: 'není vyplněné číslo účtu' };
    try { return { spayd: QR.spayd({ ucet, castka: (castka / 100).toFixed(2), mena: 'CZK', vs, zprava, prijemce, splatnost: splatnost || '' }), iban: QR.zpracujUcet(ucet).iban }; }
    catch (x) { return { chyba: String(x.message || x) }; }
  }
  function platbaNedoplatku(p, x) {
    const n = x.usek.najem;
    return platba(p.pronajimatel.ucet, -x.vysledek, n.vs, 'Nedoplatek sluzeb ' + p.obdobi.od.slice(0, 4) + ' ' + x.usek.byt.nazev, p.pronajimatel.jmeno, J.splatnost(p, n.doruceno));
  }
  function platbaPreplatku(p, x) {
    const n = x.usek.najem;
    return platba(n.ucet, x.vysledek, n.vs, 'Preplatek sluzeb ' + p.obdobi.od.slice(0, 4) + ' ' + x.usek.byt.nazev, n.jmeno, J.splatnost(p, n.doruceno));
  }
  function lhutaSlovy(p, n) {
    const d = J.splatnost(p, n.doruceno);
    if (d) return 'do ' + datumCz(d);
    return p.nastaveni.splatnost ? 'do ' + p.nastaveni.splatnost + ' dnů ode dne doručení tohoto vyúčtování' : 'nejpozději do 4 měsíců ode dne doručení tohoto vyúčtování';
  }
  /* Ukázka nesmí nikoho přivést k placení: místo platby je v kódu jen upozornění. Totéž pro účet, který byl v ukázkách dřív. */
  const jeUkazka = (p, pl) => p.ukazka || pl.iban === 'CZ6508000000192000145399' || pl.iban === QR.zpracujUcet(J.UKAZKOVY_UCET).iban;
  const obsahQr = (p, pl) => (jeUkazka(p, pl) ? 'UKÁZKA - NEPLATIT. Tenhle kód není platba.' : pl.spayd);
  function qrBlok(p, pl, qr) { return pl && pl.spayd && qr ? `<div class="qr">${qr(obsahQr(p, pl))}<small>${jeUkazka(p, pl) ? 'Ukázka, neplaťte' : 'QR Platba'}</small></div>` : ''; }
  const razitko = p => (p.ukazka ? '<div class="ukazka" aria-hidden="true">UKÁZKA</div>' : '');
  function strany(p, n, adresa, popis) {
    const P = p.pronajimatel;
    return `<div class="strany"><div><h3>Poskytovatel služeb (pronajímatel)</h3><b>${e(P.jmeno) || '…………………………'}</b><br>${e(P.adresa)}${P.kontakt ? '<br>' + e(P.kontakt) : ''}</div>
<div><h3>Příjemce služeb (nájemce)</h3><b>${e(n.jmeno) || '…………………………'}</b><br>${e(adresa)}${popis ? '<br>' + popis : ''}</div></div>`;
  }
  function podpis(p, datum) {
    return `<div class="podpis"><div>${e(p.pronajimatel.misto) || '……………………'} dne ${datum ? datumCz(datum) : '……………………'}</div><div class="cara">${e(p.pronajimatel.jmeno)}<br><small>podpis poskytovatele služeb</small></div></div>`;
  }

  /* podíl příjemce na rozúčtování slovy a čísly */
  function podil(p, v, r, j) {
    const s = r.sluzba, u = v.useky[j], w = r.vahy[j], W = soucet(r.vahy.map(x => x || 0));
    if (s.klic === 'primo') return (v.poBytech[p.byty.indexOf(u.byt)].length > 1 ? u.dny + ' z ' + v.souhrn.dnu + ' dnů' : '');
    if (s.klic === 'teplo' || s.klic === 'tepla') return 'viz rozpis níže';
    if (w == null || !(W > 0)) return '–';
    const jed = r.jednotkaVahy;
    if (s.klic === 'meridlo' || s.klic === 'smerna') return cz(w, 3) + ' z ' + cz(W, 3) + ' ' + e(s.klic === 'smerna' ? 'm³' : jed);
    return cz(w, 1) + ' z ' + cz(W, 1) + ' ' + e(jed);
  }

  /* § 6 písm. k) – srovnání s předchozím obdobím v grafické podobě */
  function graf(akt, minule, upraveno, jednotka) {
    const max = Math.max(akt, minule, upraveno, 1e-9), r = [['Toto období', akt, '#24517a'], ['Předchozí období, upravené na stejné počasí', upraveno, '#b9791f'], ['Předchozí období, naměřeno', minule, '#9aa3ab']];
    return `<svg class="graf" viewBox="0 0 640 96" role="img" aria-label="Srovnání spotřeby tepla: toto období ${e(cz(akt, 0))}, předchozí upravené ${e(cz(upraveno, 0))}">` +
      r.map(([t, h, b], i) => `<text x="0" y="${20 + i * 32}" font-size="13">${e(t)}</text><rect x="292" y="${6 + i * 32}" width="${Math.max(1, 250 * h / max).toFixed(1)}" height="19" rx="2" fill="${b}"/><text x="${(300 + 250 * h / max).toFixed(1)}" y="${20 + i * 32}" font-size="13">${e(cz(h, 0) + ' ' + jednotka)}</text>`).join('') + '</svg>';
  }

  /* příloha č. 5 vyhl. 269/2015 – předepsané texty */
  const PRILOHA5 = `<h4>Další informace o energetických konzultačních a informačních střediscích</h4><p>Energetická konzultační a informační střediska (EKIS) poskytují veřejnosti bezplatné energetické poradenství. Jejich seznam a kontaktní údaje jsou dostupné na internetové adrese: https://www.mpo-efekt.cz/cz/ekis/strediska-EKIS</p>
<h4>Odkazy na internetové stránky s informacemi o zvyšování energetické účinnosti</h4><p>https://www.mpo-efekt.cz/ · https://chytra-volba.cz/</p>
<h4>Informace o mediačních službách a mechanismech alternativního řešení sporů</h4><p>Příjemce služeb a poskytovatel služeb, kteří jsou ve sporu, se po dohodě mohou podle zákona o mediaci obrátit na zapsaného mediátora a v rámci mediace uzavřít mediační dohodu. Tu mohou následně předložit soudu ke schválení.</p>
<p>Jsou-li poskytovatel služeb a příjemce služeb vzájemně ve vztahu podnikatele a spotřebitele, může spotřebitel zahájit mimosoudní řešení sporu podle zákona o ochraně spotřebitele podáním návrhu České obchodní inspekci nebo jinému subjektu pověřenému Ministerstvem průmyslu a obchodu.</p>
<p>Jde-li o majetkový spor, může strana sporu na základě rozhodčí smlouvy (smlouvy o rozhodci nebo rozhodčí doložky) uzavřené mezi příjemcem služeb a poskytovatelem služeb zahájit u rozhodce nebo stálého rozhodčího soudu rozhodčí řízení a domáhat se vydání rozhodčího nálezu podle zákona o rozhodčím řízení a o výkonu rozhodčích nálezů. Tento postup však nelze využít, pokud jde o spor ze smlouvy mezi příjemcem služeb a poskytovatelem služeb, kteří jsou vzájemně ve vztahu spotřebitele a podnikatele, a zároveň byla rozhodčí smlouva (smlouva o rozhodci nebo rozhodčí doložka) uzavřena po 30. listopadu 2016.</p>`;

  function blokTeplo(p, v, j) {
    const T = v.sluzby.filter(r => r.sluzba.klic === 'teplo' && r.info.z), W = v.sluzby.filter(r => r.sluzba.klic === 'tepla' && r.info.z);
    const prevzate = v.sluzby.filter(r => ['teplo', 'tepla'].includes(r.sluzba.druh) && r.sluzba.klic === 'primo' && r.naklad).map(r => e(r.sluzba.nazev));
    if (!T.length && !W.length) return prevzate.length ? `<p class="pozn"><b>Příloha:</b> ${prevzate.join(' a ')} – částka je převzatá z vyúčtování společenství vlastníků nebo rozúčtovatele. Jeho kopie s rozpisem základní a spotřební složky (§ 6 vyhlášky č. 269/2015 Sb.) je k tomuto vyúčtování přiložena.</p>` : '';
    const u = v.useky[j], bi = p.byty.indexOf(u.byt), zmena = v.poBytech[bi].length > 1;
    let h = '<section class="teplo"><h2>Rozpis vytápění a teplé vody</h2>';
    const radek = (a, b, c) => `<tr><td>${a}</td><td class="c">${b}</td><td class="c">${c}</td></tr>`;
    for (const r of T) {
      const s = r.sluzba, I = r.info, A = I.jednotky[bi].A, AS = soucet(I.jednotky.map(x => x.A)), nam = I.mereni[bi], NS = soucet(I.mereni.map(m => m.celkem || 0)), jed = e(s.jednotka || 'dílků');
      const prum = r.naklad / AS, U = p.byty.map(b => b), zaj = nam.stav === 'neumoznil' ? 'odečet neumožněn – výpočet podle přílohy č. 2 vyhlášky' : nam.stav === 'technicky' ? 'měření technicky nelze – průměr zúčtovací jednotky' : '';
      h += `<h3>${e(s.nazev)}</h3><table class="tab"><thead><tr><th>Údaj</th><th class="c">Celá zúčtovací jednotka</th><th class="c">${e(u.byt.nazev)}${zmena ? ' – vaše část' : ''}</th></tr></thead><tbody>` +
        (s.dodavka > 0 ? radek('Spotřeba tepla na vytápění', cz(s.dodavka, 3) + ' GJ', '') + radek('Cena tepla', kc(Math.round(r.naklad / s.dodavka)) + '/GJ', '') + radek('Měrná spotřeba tepla', cz(s.dodavka / AS, 4) + ' GJ/m²', '') : '') +
        radek('Podlahová plocha', cz(soucet(U.map(b => +b.plocha || 0))) + ' m²', cz(+u.byt.plocha) + ' m²') +
        radek('Započitatelná podlahová plocha', cz(AS) + ' m²', cz(A) + ' m²') +
        (I.vysl.bezMeridel ? '' : radek('Přepočtený náměr' + (nam.koef !== 1 ? ' (koeficient ' + cz(nam.koef, 4) + ')' : ''), cz(NS, 1) + ' ' + jed, zaj || cz(r.vahy[j], 1) + ' ' + jed + (zmena && !nam.useky ? ' (podle klimatické náročnosti, příloha č. 3)' : ''))) +
        radek('Základní složka (' + cz(s.zakladni) + ' %) podle započitatelné plochy', kc(I.zakladni), kc(I.z[j])) +
        radek('Spotřební složka (' + cz(100 - s.zakladni) + ' %) ' + (I.vysl.bezMeridel ? 'podle započitatelné plochy' : 'podle náměrů'), kc(I.spotrebni), kc(I.s[j])) +
        `<tr class="soucet"><td>Vytápění celkem</td><td class="c">${kc(r.naklad)}</td><td class="c">${kc(r.castky[j])}</td></tr>` +
        radek('Srovnání s referenčním příjemcem služeb (průměr domu)', kc(Math.round(prum)) + '/m²', 'průměr × plocha bytu = ' + kc(Math.round(prum * A))) + '</tbody></table>';
      if (I.vysl.upraveno[bi]) h += `<p class="pozn">Náklad na 1 m² by vyšel ${I.vysl.upraveno[bi] === 'dolni' ? 'pod 70 %' : 'nad 200 %'} průměru zúčtovací jednotky, proto byla spotřební složka bytu upravena na tuto mez (§ 3 odst. 2 vyhlášky č. 269/2015 Sb.).</p>`;
      if (zmena) h += '<p class="pozn">Nájemce se v průběhu období změnil. Základní složka je mezi nájemce rozdělena podle klimatické náročnosti měsíců (příloha č. 3 vyhlášky)' + (nam.useky ? ', spotřební podle odečtu při předání bytu.' : ' a spotřební také, protože odečet při předání není znám.') + '</p>';
      const m = p.sluzby.find(x => x.id === s.id).mereni[u.byt.id], min = m && m.minule;
      if (min > 0 && nam.celkem != null && s.denostupne > 0 && s.denostupneMinule > 0)
        h += `<p><b>Srovnání spotřeby bytu s předchozím obdobím</b> (upraveno poměrem denostupňů ${cz(s.denostupne, 0)} / ${cz(s.denostupneMinule, 0)} podle přílohy č. 4 vyhlášky)</p>` + graf(nam.celkem, min, min * s.denostupne / s.denostupneMinule, s.jednotka || 'dílků');
    }
    for (const r of W) {
      const s = r.sluzba, I = r.info, A = I.jednotky[bi].A, AS = soucet(I.jednotky.map(x => x.A)), nam = I.mereni[bi], NS = soucet(I.mereni.map(m => m.celkem || 0)), dny = v.souhrn.dnu;
      const osobV = soucet(v.useky.map(x => x.osobodny)) / dny, mer = I.mereni.filter(m => m.celkem != null).length;
      h += `<h3>${e(s.nazev)}</h3><table class="tab"><thead><tr><th>Údaj</th><th class="c">Celá zúčtovací jednotka</th><th class="c">${e(u.byt.nazev)}${zmena ? ' – vaše část' : ''}</th></tr></thead><tbody>` +
        (s.dodavka > 0 ? radek('Spotřeba tepla na ohřev vody', cz(s.dodavka, 3) + ' GJ', '') + radek('Cena tepla na ohřev', kc(Math.round(I.teplo / s.dodavka)) + '/GJ', '') : '') +
        (s.dodavkaVoda > 0 ? radek('Voda spotřebovaná na teplou vodu', cz(s.dodavkaVoda, 2) + ' m³', '') + radek('Cena vody', kc(Math.round(I.voda / s.dodavkaVoda)) + '/m³', '') : '') +
        radek('Podlahová plocha', cz(AS) + ' m²', cz(A) + ' m²') + radek('Průměrný počet rozhodných osob', cz(osobV, 2), cz(u.osobodny / u.dny, 2)) +
        (I.vysl.bezMeridel ? '' : radek('Náměr vodoměrů na teplou vodu', cz(NS, 3) + ' m³', nam.celkem == null ? 'není znám – výpočet podle přílohy č. 2 vyhlášky' : cz(r.vahy[j], 3) + ' m³')) +
        radek('Teplo na ohřev – základní složka (30 %) podle plochy', kc(I.zakladni), kc(I.z[j])) + radek('Teplo na ohřev – spotřební složka (70 %)', kc(I.spotrebni), kc(I.s[j])) + radek('Voda – spotřební složka (100 %)', kc(I.voda), kc(I.v[j])) +
        `<tr class="soucet"><td>Teplá voda celkem</td><td class="c">${kc(r.naklad)}</td><td class="c">${kc(r.castky[j])}</td></tr>` +
        (mer ? radek('Srovnání s referenčním příjemcem služeb (průměr na byt)', cz(NS / mer, 2) + ' m³', '') : '') + '</tbody></table>';
    }
    if (p.nastaveni.dodavatelTepla) h += `<h4>Údaje dodavatele tepla (zdroje energie, emise, daně a poplatky v ceně)</h4><p>${nl(p.nastaveni.dodavatelTepla)}</p>`;
    h += `<div class="priloha5"><h4>Energetické konzultační a informační středisko v kraji</h4><p>${p.nastaveni.ekis ? nl(p.nastaveni.ekis) : '……………………………………………………………… (doplní poskytovatel služeb)'}</p>${PRILOHA5}</div></section>`;
    return h;
  }

  function vyuctovani(p, v, x, qr) {
    const u = x.usek, n = u.najem, j = v.useky.indexOf(u), zal = x.zalohySluzeb, celeObdobi = u.dny === v.souhrn.dnu;
    const osobPrumer = u.osobodny / u.dny, konst = u.mesice.every(m => m.osob === u.mesice[0].osob);
    let h = `<article class="list">${razitko(p)}<header><h1>Vyúčtování služeb spojených s užíváním bytu</h1><p class="podtitul">za zúčtovací období ${obdobi(p)}</p></header>` +
      strany(p, n, p.dum.adresa, `${e(u.byt.nazev)}${u.byt.plocha ? ', podlahová plocha ' + cz(+u.byt.plocha) + ' m²' : ''}<br>užívání ${usekText(u)} (${u.dny} dnů)`);
    h += `<table class="tab hlavni"><thead><tr><th>Služba</th><th>Způsob rozúčtování a váš podíl</th><th class="c">Náklad celkem</th><th class="c">Váš náklad</th><th class="c">Zálohy</th><th class="c">Rozdíl</th></tr></thead><tbody>`;
    v.sluzby.forEach((r, i) => {
      if (!r.naklad && !x.naklady[i] && !(zal && zal[i])) return;
      const z = zal ? zal[i] : null;
      h += `<tr><td>${e(r.sluzba.nazev)}</td><td class="maly">${e(J.KLICE[r.sluzba.klic].nazev)}${(t => t && '<br>' + t)(podil(p, v, r, j))}</td><td class="c">${kc(r.naklad)}</td><td class="c">${kc(x.naklady[i])}</td><td class="c">${z == null ? '–' : kc(z)}</td><td class="c">${z == null ? '–' : kc(z - x.naklady[i])}</td></tr>`;
    });
    h += `</tbody><tfoot><tr class="soucet"><td colspan="2">Celkem</td><td class="c">${kc(v.souhrn.naklad)}</td><td class="c">${kc(x.naklad)}</td><td class="c">${kc(x.prijato)}</td><td class="c">${kc(x.prijato - x.naklad)}</td></tr>` +
      (x.zaokr ? `<tr><td colspan="5">Zaokrouhlení na celé koruny</td><td class="c">${kc(x.zaokr)}</td></tr>` : '') + '</tfoot></table>';
    const ned = x.vysledek < 0, nula = x.vysledek === 0;
    h += `<div class="vysledek ${nula ? '' : ned ? 'ned' : 'pre'}"><div class="vysl-text"><div class="nad">${nula ? 'Výsledek vyúčtování' : ned ? 'Nedoplatek' : 'Přeplatek'}</div><div class="castka">${kc(Math.abs(x.vysledek))}</div>`;
    if (ned) {
      const pl = platbaNedoplatku(p, x);
      h += `<p>Nedoplatek prosím uhraďte ${lhutaSlovy(p, n)}.</p>` + (p.pronajimatel.ucet ? `<p>Účet: <b>${e(p.pronajimatel.ucet)}</b>${n.vs ? '<br>Variabilní symbol: <b>' + e(n.vs) + '</b>' : ''}</p>` : '') + '</div>' + qrBlok(p, pl, qr);
    } else h += (nula ? '<p>Zálohy přesně pokryly náklady, nic se nedoplácí ani nevrací.</p>' : `<p>Přeplatek vrátíme ${lhutaSlovy(p, n)}${n.ucet ? ' na účet <b>' + e(n.ucet) + '</b>' : ''}.</p>`) + '</div>';
    h += '</div>';
    if (p.nastaveni.tisknoutMesice) {
      const M = u.mesice, bl = 12;
      for (let i = 0; i < M.length; i += bl) {
        const c = M.slice(i, i + bl), pl = x.platby.slice(i, i + bl);
        h += `<table class="tab mesice"><thead><tr><th>Měsíc</th>${c.map(m => '<th class="c">' + J.mesicCz(m.ym, true) + '</th>').join('')}</tr></thead><tbody><tr><td>Rozhodné osoby</td>${c.map(m => '<td class="c">' + cz(m.osob) + '</td>').join('')}</tr><tr><td>Přijaté zálohy (Kč)</td>${pl.map(q => '<td class="c">' + kc(q.prijato, true).replace(/,00$/, '') + '</td>').join('')}</tr></tbody></table>`;
      }
    } else h += `<p>Počet rozhodných osob: ${konst ? cz(u.mesice[0].osob) : 'průměrně ' + cz(osobPrumer, 2)}. Přijaté měsíční zálohy celkem ${kc(x.prijato)}.</p>`;
    const mer = v.sluzby.filter(r => r.info.mereni).map(r => {
      const s = r.sluzba, m = s.mereni[u.byt.id]; if (!m) return '';
      const zmena = v.poBytech[p.byty.indexOf(u.byt)].length > 1, q = zmena && !m.odectenoPriZmene ? m.celkem : m.useky[u.klic] || m.celkem, hd = J.hodnota(q);
      if (hd == null) return '';
      return `<tr><td>${e(s.nazev)}</td><td class="c">${q.mnoz != null || q.poc == null ? '–' : cz(q.poc, 3)}</td><td class="c">${q.mnoz != null || q.kon == null ? '–' : cz(q.kon, 3)}</td><td class="c">${cz(hd, 3)} ${e(s.jednotka)}${zmena && !m.odectenoPriZmene ? ' (celý byt)' : ''}</td></tr>`;
    }).join('');
    if (mer) h += `<table class="tab"><thead><tr><th>Stavy měřidel v bytě</th><th class="c">Počáteční</th><th class="c">Konečný</th><th class="c">Rozdíl</th></tr></thead><tbody>${mer}</tbody></table>`;
    const nav = p.nastaveni.navrhZaloh ? J.navrhZaloh(v, x) : null;
    if (nav && (!n.do || J.den(n.do) >= J.den(p.obdobi.do) + 1)) {
      const novy = soucet(nav);
      h += `<div class="navrh"><h3>Nová výše měsíčních záloh</h3><p>${p.nastaveni.zalohyOd ? 'Od ' + datumCz(p.nastaveni.zalohyOd) : 'Od prvního dne měsíce následujícího po doručení'} <b>${kc(novy)}</b> měsíčně (dosud ${kc(x.predpis)}): ${p.sluzby.map((s, i) => nav[i] ? e(s.nazev) + ' ' + kc(nav[i]) : '').filter(Boolean).join(', ')}. Důvod: skutečné náklady za uplynulé zúčtovací období, jedna dvanáctina zaokrouhlená na desetikoruny nahoru${p.sluzby.some((s, i) => s.druh === 'voda' && nav[i]) ? ', u vody na celé koruny dolů' : ''}.</p></div>`;
    }
    if (n.poznamka || p.nastaveni.poznamka) h += `<p>${nl([n.poznamka, p.nastaveni.poznamka].filter(Boolean).join('\n'))}</p>`;
    h += `<div class="pouceni"><b>Poučení.</b> Do 30 dnů od doručení můžete písemně požádat o doložení nákladů na jednotlivé služby, způsobu rozúčtování a stanovení záloh a o pořízení kopií podkladů. Námitky ke způsobu a obsahu vyúčtování můžete podat do 30 dnů od doručení, popřípadě od doložení podkladů; bez námitek v této lhůtě platí, že s vyúčtováním souhlasíte (§ 8 zákona č. 67/2013 Sb.).</div>`;
    h += podpis(p, p.nastaveni.vystaveno) + blokTeplo(p, v, j) + '</article>';
    return h;
  }

  function jistota(p, n, k, dnes, qr) {
    const byt = p.byty.find(b => b.id === n.bytId) || { nazev: '' }, vracet = k.kVraceni >= 0, konec = J.jeDatum(n.kauce.vraceno);
    let h = `<article class="list">${razitko(p)}<header><h1>Vyúčtování peněžité jistoty</h1><p class="podtitul">${e(byt.nazev)}, ${e(p.dum.adresa)}</p></header>` + strany(p, n, '', n.do ? 'nájem ' + datumCz(n.od) + ' – ' + datumCz(n.do) : 'nájem od ' + datumCz(n.od)).replace('</b><br><br>', '</b><br>').replace('Poskytovatel služeb (pronajímatel)', 'Pronajímatel').replace('Příjemce služeb (nájemce)', 'Nájemce');
    h += `<table class="tab"><thead><tr><th>Položka</th><th class="c">Částka</th></tr></thead><tbody>` +
      k.radky.map(r => `<tr><td>Složeno ${datumCz(r.datum)}</td><td class="c">${kc(r.castka)}</td></tr><tr><td class="odsad">úrok ${cz(n.kauce.sazba, 3)} % ročně za ${r.dnu} dnů (do ${datumCz(k.konec)})</td><td class="c">${kc(r.urok)}</td></tr>`).join('') +
      `<tr class="soucet"><td>Jistota s úroky</td><td class="c">${kc(k.vlozeno + k.urok)}</td></tr>` +
      n.kauce.srazky.filter(s => hal(s.castka) > 0).map(s => `<tr><td>Započteno: ${e(s.popis) || 'pohledávka z nájmu'}</td><td class="c">${kc(-hal(s.castka))}</td></tr>`).join('') +
      `</tbody></table><div class="vysledek ${vracet ? 'pre' : 'ned'}"><div class="vysl-text"><div class="nad">${vracet ? 'K vrácení nájemci' : 'Nájemce doplatí'}${konec ? '' : ' (výpočet ke dni ' + datumCz(k.konec) + ')'}</div><div class="castka">${kc(Math.abs(k.kVraceni))}</div>`;
    const pl = vracet ? null : platba(p.pronajimatel.ucet, -k.kVraceni, n.vs, 'Doplatek po zapocteni jistoty ' + byt.nazev, p.pronajimatel.jmeno);
    if (vracet && n.ucet) h += `<p>Na účet <b>${e(n.ucet)}</b>.</p>`;
    if (!vracet && p.pronajimatel.ucet) h += `<p>Na účet <b>${e(p.pronajimatel.ucet)}</b>${n.vs ? ', variabilní symbol <b>' + e(n.vs) + '</b>' : ''}.</p>`;
    h += '</div>' + qrBlok(p, pl, qr) + '</div>';
    h += `<p class="pozn">Úrok je jednoduchý, počítá se ode dne složení do dne vrácení podle skutečného počtu dnů v roce. ${n.kauce.sjednana ? 'Sazba je ujednaná ve smlouvě.' : 'Sazba není ujednaná; použita je sazba obvyklá u bankovních úvěrů v době uzavření smlouvy (§ 1802 občanského zákoníku).'} Při skončení nájmu pronajímatel jistotu vrátí a započte si, co mu nájemce z nájmu dluží (§ 2254 odst. 2 občanského zákoníku).</p>`;
    return h + podpis(p, konec ? n.kauce.vraceno : dnes).replace('podpis poskytovatele služeb', 'podpis pronajímatele') + '</article>';
  }

  function prehled(p, v) {
    let h = `<article class="list sirka">${razitko(p)}<header><h1>Přehled rozúčtování – ${e(p.nazev)}</h1><p class="podtitul">${e(p.dum.adresa)} · ${obdobi(p)}</p></header><table class="tab prehled${v.sluzby.length > 10 ? ' husta' : ''}"><thead><tr><th>Kdo a kdy</th>${v.sluzby.map(r => '<th class="c">' + e(r.sluzba.nazev) + '</th>').join('')}<th class="c">Náklady</th><th class="c">Zálohy</th><th class="c">Výsledek</th></tr></thead><tbody>`;
    for (const x of v.ucty) {
      const u = x.usek, bez = x.vlastnik || x.pausal;
      h += `<tr><td>${e(u.byt.nazev)}: ${e(kdo(x))}<br><small>${usekText(u)}</small></td>${x.naklady.map(c => '<td class="c">' + kc(c, true) + '</td>').join('')}<td class="c">${kc(x.naklad, true)}</td><td class="c">${bez ? '–' : kc(x.prijato, true)}</td><td class="c">${bez ? '–' : kc(x.vysledek, true)}</td></tr>`;
    }
    h += `</tbody><tfoot><tr class="soucet"><td>Celkem</td>${v.sluzby.map(r => '<td class="c">' + kc(r.naklad, true) + '</td>').join('')}<td class="c">${kc(v.souhrn.naklad, true)}</td><td class="c">${kc(v.souhrn.prijato, true)}</td><td class="c">${kc(v.souhrn.preplatky - v.souhrn.nedoplatky, true)}</td></tr></tfoot></table><p class="pozn">Částky v Kč. Kladný výsledek = přeplatek nájemce, záporný = nedoplatek.</p></article>`;
    return h;
  }
  function kdo(x) {
    const n = x.usek.najem;
    return !n ? 'neobsazeno (nese pronajímatel)' : (n.jmeno || 'bez jména') + (x.vlastnik ? ' (pronajímatel)' : x.pausal ? ' (paušál)' : '');
  }

  function text(p, v, x) {
    const n = x.usek.najem, ned = x.vysledek < 0;
    return 'Dobrý den,\n\nposílám vyúčtování služeb za období ' + obdobi(p) + ' (' + x.usek.byt.nazev + ', ' + p.dum.adresa + ').\n\n' +
      p.sluzby.map((s, i) => x.naklady[i] ? '• ' + s.nazev + ': ' + kc(x.naklady[i]) : '').filter(Boolean).join('\n') +
      '\n\nNáklady celkem: ' + kc(x.naklad) + '\nPřijaté zálohy: ' + kc(x.prijato) + '\n' + (x.vysledek === 0 ? 'Výsledek: 0,00 Kč' : (ned ? 'Nedoplatek: ' : 'Přeplatek: ') + kc(Math.abs(x.vysledek))) + '\n\n' +
      (ned ? 'Prosím o úhradu ' + lhutaSlovy(p, n) + (p.pronajimatel.ucet ? ' na účet ' + p.pronajimatel.ucet + (n.vs ? ', variabilní symbol ' + n.vs : '') : '') + '.' : x.vysledek > 0 ? 'Přeplatek vrátím ' + lhutaSlovy(p, n) + (n.ucet ? ' na účet ' + n.ucet : '. Napište mi prosím číslo účtu') + '.' : '') +
      '\n\nNámitky nebo žádost o doložení nákladů můžete podat písemně do 30 dnů od doručení.\n\nS pozdravem\n' + p.pronajimatel.jmeno + (p.pronajimatel.kontakt ? '\n' + p.pronajimatel.kontakt : '');
  }

  const api = { vyuctovani, jistota, prehled, text, kdo, usekText, platbaNedoplatku, platbaPreplatku, obdobi, platba, obsahQr, qrBlok, strany, podpis, razitko, nl, escHtml: e };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.VYUCTOVANI_LIST = api;
})(typeof window !== 'undefined' ? window : globalThis);
