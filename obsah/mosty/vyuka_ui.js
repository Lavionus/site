/* ============================================================
   Mostní dílna – výuka v postranním panelu: styčníková a průsečná
   metoda, příčinkové čáry a vlastní kmitání na právě postaveném mostě.
   Čísla dává vyuka.js, tady se jen zapisují do rovnic a kreslí.
   Volá ui.js: MOSTY_VYUKA_UI(api) → { typ, otevri, zavri, vypis, … }.
   ============================================================ */
window.MOSTY_VYUKA_UI = function (A) {
  'use strict';
  const { M, S, $, esc } = A, minus = f => (x, d) => f(x, d).replace('-', '−'), cislo = minus(A.cislo), kN = minus(A.kN), Y = MOSTY_VYUKA, KLIC = 'webapp_mosty_vyuka', NAZVY = { stycnik: '⚖️ Styčníková metoda', prusek: '✂️ Průsečná metoda', cara: '📈 Příčinkové čáry', kmit: '〰️ Vlastní kmitání' };
  let typ = null, krok = 0, prut = -1, podpora = -1, vid = 0, sam = false, odhaleno = '', data = null, tvary = null, podpis = '';
  /** Postup z úložiště; poškozené hodnoty se zahodí. */
  const ctiPostup = () => { const d = A.cti(KLIC, null) || {}, c = x => Number.isFinite(x) && x > 0 ? Math.floor(x) : 0, r = { metody: {}, dobre: c(d.dobre), spatne: c(d.spatne), cele: c(d.cele) }; for (const k of Object.keys(NAZVY)) if (d.metody && d.metody[k]) r.metody[k] = 1; return r; };
  const post = ctiPostup(), pricti = (k, metoda) => { const d = ctiPostup(); for (const q of ['dobre', 'spatne', 'cele']) post[q] = Math.max(post[q], d[q]); Object.assign(post.metody, d.metody); if (metoda) post.metody[metoda] = 1; else post[k]++; A.zapis(KLIC, post); };
  const zn = (x, d) => (x < 0 ? '−' : '+') + ' ' + kN(Math.abs(x), d), druh = N => N > 50 ? '<span class="tah">tah</span>' : N < -50 ? '<span class="tlak">tlak</span>' : 'bez síly', koef = c => cislo(Math.abs(c), 3), nPr = i => 'N' + String(i + 1).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
  /** Levá strana rovnice se dvěma neznámými: „0,600 · N₄ − 1,000 · N₅“ */
  const levo = (nez, k) => nez.map((q, j) => { const c = q.smer[k]; if (Math.abs(c) < 5e-4) return ''; return { z: c < 0, t: `${koef(c)} · ${nPr(q.prut)}` }; }).filter(Boolean).map((q, j) => (j ? (q.z ? ' − ' : ' + ') : q.z ? '−' : '') + q.t).join('');
  const souhlas = (N, i, st) => { const mkp = (st.Nr || st.N)[i], d = Math.abs(N - mkp), ok = d < Math.max(20, Math.abs(mkp) * 1e-4); return `<p class="souhlas${ok ? '' : ' ne'}">${ok ? `✓ Dílna vypočítala metodou konečných prvků totéž: ${kN(mkp)} kN.` : `Dílna má ${kN(mkp)} kN.`}</p>`; };
  const hlava = (ted, vse) => `<h2>${NAZVY[typ]}</h2>` + (vse ? `<div class="kroky"><button class="tl" data-uc="zpet" ${ted ? '' : 'disabled'} aria-label="Předchozí krok">←</button><span class="pruh" role="progressbar" aria-valuemin="0" aria-valuemax="${vse}" aria-valuenow="${ted}"><i style="width:${ted / vse * 100}%"></i></span><span>${`${ted} / ${vse}`}</span><button class="tl hlavni-tl" data-uc="dal" ${ted < vse ? '' : 'disabled'} aria-label="Další krok">→</button></div>` : '');
  const pata = () => `<div class="rada" style="margin-top:10px"><button class="tl" data-prikaz="konecVyuky">Zavřít výuku</button></div>`;
  const vlastniPocet = () => `<label class="sam"><input type="checkbox" id="ucSam" style="width:17px;height:17px"${sam ? ' checked' : ''}>Nejdřív počítám já</label>`;
  const pole = nez => `<div class="sam">${nez.map(i => `<label>${nPr(i)} = <input inputmode="decimal" data-odpoved="${i}" autocomplete="off"> kN</label>`).join('')}<button class="tl hlavni-tl" data-uc="overit">Ověřit</button><button class="tl" data-uc="odhalit">Ukázat výsledek</button></div><p id="ucRada" role="status">Tah pište kladně, tlak se znaménkem minus. Stačí přesnost na 2 %.</p>`;
  const tabulka = (hl, radky, soucet) => `<table><thead><tr>${hl.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${radky.map(r => `<tr>${r.map(b => `<td>${b}</td>`).join('')}</tr>`).join('')}${soucet ? `<tr>${soucet.map(b => `<th>${b}</th>`).join('')}</tr>` : ''}</tbody></table>`;

  /* ---------------- přepočet ---------------- */
  function spocti() {
    const m = S.most, st = A.vyp.st; data = null; if (!st || !st.ok) return; const p = JSON.stringify([m.uzly, m.pruty, S.podil, typ, prut, podpora]); if (p !== podpis) { podpis = p; if (typ !== 'stycnik') odhaleno = ''; }
    if (typ === 'stycnik') { data = Y.stycnikova(m, st); krok = Math.min(krok, data.kroky.length); }
    else if (typ === 'prusek') { if (prut < 0 || prut >= m.pruty.length) prut = vychozi(); data = Y.prusecna(m, st, prut); }
    else if (typ === 'cara') { if (podpora < 0 && (prut < 0 || prut >= m.pruty.length)) prut = vychozi(); const ob = A.vyp.ob && A.vyp.ob.ok ? A.vyp.ob : A.vyp.trasa.ok ? M.obalka(m) : null, c = ob && ob.ok ? Y.cara(m, ob, podpora >= 0 ? { uzel: podpora } : { prut }) : null; data = { c, ob, u: c && Y.ucinek(m, ob, c, S.podil * A.rozsah()), n: c && Y.nejhorsi(m, ob, c) }; }
  }
  const vychozi = () => { const v = A.vyp.st.vyuziti, k = S.most.pruty.map((_, i) => i); return k.sort((a, b) => (M.PROFILY[S.most.pruty[a][2]].deck ? 1 : 0) - (M.PROFILY[S.most.pruty[b][2]].deck ? 1 : 0) || v[b].v - v[a].v)[0]; };

  /* ---------------- panel ---------------- */
  function vypis() {
    if (!typ) return; const el = $('oVyuka'), st = A.vyp.st;
    if (!S.most.pruty.length || !st || !st.ok) { data = null; el.innerHTML = hlava() + '<p>Nejdřív postavte most, který drží. Síly jdou počítat, jen když se konstrukce nehýbe.</p><div class="rada"><button class="tl" data-prikaz="vzory">🌉 Vzorové mosty</button><button class="tl" data-prikaz="konecVyuky">Zavřít výuku</button></div>'; return; }
    if (typ === 'kmit') { el.innerHTML = kmitHtml(); napoj(); return; }
    spocti(); el.innerHTML = (typ === 'stycnik' ? stycnikHtml(st) : typ === 'prusek' ? prusekHtml(st) : caraHtml(st)) + pata(); napoj(); A.prekresli();
  }
  function napoj() {
    if ($('ucSam')) $('ucSam').onchange = e => { sam = e.target.checked; odhaleno = ''; vypis(); }; if ($('ucPrut')) $('ucPrut').onchange = e => { const [a, b] = e.target.value.split(':'); if (a === 'r') podpora = +b; else { podpora = -1; prut = +b; } vypis(); $('ucPrut').focus(); };
    $('oVyuka').querySelectorAll('[data-odpoved]').forEach(i => { i.onkeydown = e => { if (e.key === 'Enter') over(); }; });
  }
  const vyberPrutu = (reakce, st) => { const m = S.most, p = m.pruty.map((q, i) => `<option value="p:${i}"${podpora < 0 && i === prut ? ' selected' : ''}>${`Prut ${i + 1} (${q[0] + 1}–${q[1] + 1})`}</option>`).join(''); return `<div class="pole"><label for="ucPrut">${reakce ? 'Čára pro' : 'Počítaný prut'}</label><select id="ucPrut">${reakce ? `<optgroup label="Pruty">${p}</optgroup><optgroup label="Podpory, svislá reakce">${st.reakce.map(r => `<option value="r:${r.uzel}"${podpora === r.uzel ? ' selected' : ''}>${`Podpora ve styčníku ${r.uzel + 1}`}</option>`).join('')}</optgroup>` : p}</select></div>`; };

  function reakceHtml(re, kratce) {
    const R = [...re.R.entries()], rad = R.map(([u, r]) => [`Styčník ${u + 1}`, kN(r[0]), kN(r[1])]);
    if (!re.urcite) return `<p>Neznámých sil v podporách je víc než tři, a celý most dává jen tři rovnice rovnováhy. Síly v podporách jsou proto převzaté z výpočtu metodou konečných prvků.</p>${tabulka(['Podpora [kN]', 'Vodorovně', 'Svisle'], rad)}`;
    const a = re.pevna + 1, b = re.posuvna + 1, Rb = re.R.get(re.posuvna)[1], Ra = re.R.get(re.pevna);
    return (kratce ? '' : `<p>Celý most drží jen podpory ${a} a ${b}. Momenty všech sil k podpoře ${a} se musí vyrušit, z toho vyjde síla v podpoře ${b}. Zbytek svislého zatížení nese podpora ${a}.</p>`)
      + `<div class="rovnice">${`Momenty zatížení k podpoře ${a}: ${kN(re.soucetM)} kNm`}<br>${`Rameno podpory ${b}: ${cislo(Math.abs(re.rameno), 2)} m`}<br><b>${`R${b} = ${kN(-re.soucetM * Math.sign(re.rameno))} : ${cislo(Math.abs(re.rameno), 2)} = ${kN(Rb)} kN`}</b><br>${`Svislé zatížení celkem: ${kN(-re.soucetF[1])} kN`}<br><b>${`R${a} = ${kN(-re.soucetF[1])} ${zn(-Rb)} = ${kN(Ra[1])} kN`}</b>${Math.abs(Ra[0]) > 50 ? `<br><b>${`Vodorovně podpora ${a}: ${kN(Ra[0])} kN`}</b>` : ''}</div>`
      + `<details><summary>Momenty po styčnících</summary>${tabulka(['Styčník', 'Rameno [m]', 'Síla [kN]', 'Moment [kNm]'], re.momenty.map(q => [q.uzel + 1, cislo(q.x, 2), kN(q.F[1]), kN(q.M)]), ['Součet', '', '', kN(re.soucetM)])}</details>`;
  }

  function stycnikHtml(st) {
    const n = data.kroky.length; let h = hlava(krok, n);
    if (!krok) { h += '<p>Každý styčník stojí, takže se síly v něm musí vyrušit. Začíná se tam, kde neznámých sil nejsou víc než dvě. K tomu je nejdřív potřeba znát síly v podporách.</p>' + reakceHtml(data.reakce); return h + vlastniPocet(); }
    const k = data.kroky[krok - 1], u = k.uzel + 1, nez = k.nezname, skryte = sam && odhaleno !== 's' + krok, zn2 = [], P = (nazev, x, y) => zn2.push([nazev, kN(x), kN(y)]);
    for (const z of k.zname) P(`Prut ${z.prut + 1} (${kN(z.N)} kN)`, z.N * z.smer[0], z.N * z.smer[1]); P('Zatížení', k.F[0], k.F[1]); if (k.reakce) P('Podpora', k.reakce[0], k.reakce[1]);
    h += `<p><b>${`Styčník ${u}.`}</b> ${k.zpusob === 'dve' ? `Neznámé jsou jen síly v prutech ${nez[0].prut + 1} a ${nez[1].prut + 1}. Dvě rovnice na ně stačí.` : k.zpusob === 'jedna' ? `Zbývá jediná neznámá, prut ${nez[0].prut + 1}.` : `Neznámých je víc, ale kromě prutu ${nez[0].prut + 1} leží všechny v jedné přímce. Ve směru kolmo na ni zůstane jen on.`}</p>`;
    if (k.zpusob === 'kolmo') { const nn = k.normala, c = nez[0].smer[0] * nn[0] + nez[0].smer[1] * nn[1], S1 = k.S[0] * nn[0] + k.S[1] * nn[1]; h += `<div class="rovnice">${`Kolmo na přímku: ${c < 0 ? '−' : ''}${koef(c)} · ${nPr(nez[0].prut)} ${zn(S1)} = 0`}`; }
    else { const vod = levo(nez, 0), sv = levo(nez, 1); h += `<div class="rovnice">${vod ? `Vodorovně: ${vod} ${zn(k.S[0])} = 0` : ''}${vod && sv ? '<br>' : ''}${sv ? `Svisle: ${sv} ${zn(k.S[1])} = 0` : ''}`; }
    if (!skryte) h += nez.map(q => `<br><b>${nPr(q.prut)} = ${kN(q.N)} kN</b> (${druh(q.N)})`).join(''); h += '</div>';
    h += `<details><summary>${`Odkud jsou čísla ${kN(k.S[0])} a ${kN(k.S[1])}`}</summary>${tabulka(['Známé síly [kN]', 'Vodorovně', 'Svisle'], zn2, ['Součet', kN(k.S[0]), kN(k.S[1])])}</details>`;
    if (skryte) h += pole(nez.map(q => q.prut)); else { h += obrazec(k) + nez.map(q => souhlas(q.N, q.prut, st)).join(''); if (krok === n) h += data.zbyva.length ? `<p>${prebyva(st) > 0 ? `Zbylo prutů: ${data.zbyva.length}. Rovnováha styčníků na ně nestačí, protože most má prutů nebo podpor víc, než je nutné (je staticky neurčitý). Jejich síly rozdělí až tuhost prutů.` : `Zbylo prutů: ${data.zbyva.length}. Most je sice staticky určitý, ale v žádném zbylém styčníku už dvě rovnice nestačí. Pomůže průsečná metoda, nebo vyřešit rovnice více styčníků najednou.`}</p>` : '<p><b>Hotovo, znáte sílu v každém prutu.</b> Zkuste posunout vozidlo a projít kroky znovu.</p>'; }
    return h + vlastniPocet();
  }
  /** O kolik má most víc prutů a vazeb, než potřebuje (povolená lana se nepočítají). */
  const prebyva = st => M.urcitost(S.most).stupen - (st.volna || []).length;
  /** Silový obrazec: síly ve styčníku nakreslené za sebou se musí uzavřít. */
  function obrazec(k) {
    if (k.zpusob === 'kolmo') return ''; const f = []; if (Math.hypot(...k.F) > 50) f.push([k.F[0], k.F[1], 'var(--warn)', 'zatížení']); if (k.reakce && Math.hypot(...k.reakce) > 50) f.push([k.reakce[0], k.reakce[1], 'var(--ok)', 'podpora']);
    for (const z of [...k.zname, ...k.nezname]) if (Math.abs(z.N) > 50) f.push([z.N * z.smer[0], z.N * z.smer[1], z.N > 0 ? 'var(--tah)' : 'var(--tlak)', String(z.prut + 1)]); if (f.length < 2) return '';
    let x = 0, y = 0; const b = [[0, 0]]; for (const q of f) { x += q[0]; y += q[1]; b.push([x, y]); } const xs = b.map(q => q[0]), ys = b.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z = Math.min(230 / (x1 - x0 || 1), 120 / (y1 - y0 || 1)), w = 300, v = Math.max(50, (y1 - y0) * z + 46), X = q => (w - (x1 - x0) * z) / 2 + (q - x0) * z, Yy = q => v / 2 + ((y0 + y1) / 2 - q) * z;
    let h = `<svg class="obrazec" viewBox="0 0 ${w} ${v.toFixed(0)}" role="img" aria-label="Silový obrazec: šipky sil navazují a uzavřou se">`;
    f.forEach((q, i) => { const a = b[i], c = b[i + 1], ax = X(a[0]), ay = Yy(a[1]), bx = X(c[0]), by = Yy(c[1]), l = Math.hypot(bx - ax, by - ay); if (l < 1.5) return; const ux = (bx - ax) / l, uy = (by - ay) / l, s = Math.min(8, l * 0.6); h += `<path d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${(bx - ux * s).toFixed(1)} ${(by - uy * s).toFixed(1)}" stroke="${q[2]}" stroke-width="2.4"/><path d="M${bx.toFixed(1)} ${by.toFixed(1)}L${(bx - ux * s - uy * s * 0.5).toFixed(1)} ${(by - uy * s + ux * s * 0.5).toFixed(1)}L${(bx - ux * s + uy * s * 0.5).toFixed(1)} ${(by - uy * s - ux * s * 0.5).toFixed(1)}Z" fill="${q[2]}"/>`; if (l > 16) h += `<text x="${((ax + bx) / 2 - uy * 11).toFixed(1)}" y="${((ay + by) / 2 + ux * 11 + 4).toFixed(1)}" font-size="11" text-anchor="middle" fill="${q[2]}">${q[3]}</text>`; });
    return h + '</svg><p style="font-size:.78rem">Silový obrazec: všechny síly styčníku za sebou se vrátí do výchozího bodu, tedy se vyruší. Čísla jsou pruty.</p>';
  }

  function prusekHtml(st) {
    const d = data; let h = hlava() + vyberPrutu(false, st);
    if (!d.ok) return h + `<p>${d.volne ? 'Tohle lano je teď povolené a nic nepřenáší. Vyberte jiný prut.' : 'Tímto prutem nejde vést řez, který by most rozdělil a šel nejvýš třemi pruty. Taková místa řeší styčníková metoda. Vyberte jiný prut.'}</p>`;
    const jine = d.rez.filter(i => i !== prut), skryte = sam && odhaleno !== 'p' + podpis, w = d.normala ? 'kN' : 'kNm';
    h += `<p>${jine.length > 1 ? `Myšlený řez protne pruty ${prut + 1}, ${jine[0] + 1} a ${jine[1] + 1}.` : `Myšlený řez protne pruty ${prut + 1} a ${jine[0] + 1}.`} <span>${d.vlevo ? 'Nechte si jen levou část mostu: i ta musí být v rovnováze.' : 'Nechte si jen pravou část mostu: i ta musí být v rovnováze.'}</span></p>`;
    h += d.bod ? `<p>${jine.length > 1 ? `Pruty ${jine[0] + 1} a ${jine[1] + 1} míří do bodu O (x = ${cislo(d.bod[0], 2)} m, y = ${cislo(d.bod[1], 2)} m). K němu nemají žádný moment, takže v rovnici zůstane jediná neznámá.` : `Prut ${jine[0] + 1} prochází bodem O (x = ${cislo(d.bod[0], 2)} m, y = ${cislo(d.bod[1], 2)} m). K němu nemá žádný moment, takže v rovnici zůstane jediná neznámá.`}</p>` : `<p>${`Pruty ${jine.map(i => i + 1).join(', ')} jsou rovnoběžné. Ve směru kolmo na ně nic nepřenesou, takže tam stačí součet sil.`}</p>`;
    h += `<div class="rovnice">${d.bod ? `Momenty k bodu O: ${d.rameno < 0 ? '−' : ''}${cislo(Math.abs(d.rameno), 3)} · ${nPr(prut)} ${zn(d.soucet)} = 0` : `Kolmo na rovnoběžné pruty: ${d.rameno < 0 ? '−' : ''}${cislo(Math.abs(d.rameno), 3)} · ${nPr(prut)} ${zn(d.soucet)} = 0`}${skryte ? '' : `<br><b>${nPr(prut)} = ${kN(d.N)} kN</b> (${druh(d.N)})`}</div>`;
    h += `<details><summary>${`Odkud je číslo ${kN(d.soucet)} ${w}`}</summary>${tabulka(['Síla ve styčníku', 'Vodorovně [kN]', 'Svisle [kN]', d.bod ? 'Moment [kNm]' : 'Průmět [kN]'], d.sily.map(q => [`${q.uzel + 1} (${q.druh === 'reakce' ? I18N.t('podpora') : I18N.t('zatížení')})`, kN(q.F[0]), kN(q.F[1]), kN(q.M)]), ['Součet', '', '', kN(d.soucet)])}</details>`;
    h += `<details><summary>Síly v podporách</summary>${reakceHtml(d.reakce, true)}</details>`;
    return h + (skryte ? pole([prut]) : souhlas(d.N, prut, st)) + vlastniPocet() + '<p style="font-size:.78rem">Říká se jí také Ritterova metoda. Prut vyberete i klepnutím na staveništi.</p>';
  }

  function caraHtml(st) {
    const m = S.most, d = data; let h = hlava() + vyberPrutu(true, st);
    if (!d.c) return h + `<p>${A.vyp.trasa.ok ? 'U mostu s lany příčinkové čáry neplatí: lana se podle polohy břemene povolují a soustava se tím mění.' : esc(A.vyp.trasa.duvod)}</p>`;
    const nej = d.c.reduce((a, q) => Math.abs(q[1]) > Math.abs(a[1]) ? q : a), s0 = M.statika(m, null, A.vyp.res), vl = podpora >= 0 ? s0.reakce.find(r => r.uzel === podpora).y : (s0.Nr || s0.N)[prut], r = podpora >= 0 ? st.reakce.find(q => q.uzel === podpora).y : (st.Nr || st.N)[prut], celkem = vl + d.u.soucet, ok = Math.abs(celkem - r) < Math.max(20, Math.abs(r) * 1e-4);
    h += `<p>${podpora >= 0 ? `Čára říká, jakou částí se na podpoře projeví svislá síla, která stojí právě tam. Největší podíl ${cislo(nej[1], 2)} má síla na x = ${cislo(nej[0], 1)} m.` : `Čára říká, jakou částí se v prutu projeví svislá síla, která stojí právě tam. Nahoře tah, dole tlak. Nejvíc (${cislo(nej[1], 2)}) působí síla na x = ${cislo(nej[0], 1)} m.`}</p>`;
    h += tabulka(['Náprava na x', 'Tíha P [kN]', 'Podíl η', 'P · η [kN]'], d.u.napravy.map(q => [`${cislo(q.x, 2)} m`, kN(q.P), cislo(q.eta, 3), kN(q.P * q.eta)]), ['Součet', '', '', kN(d.u.soucet)]);
    h += `<div class="rovnice" style="margin-top:9px">${`Vlastní tíha ${kN(vl)} ${zn(d.u.soucet)} od vozidla`}<br><b>${podpora >= 0 ? `R${podpora + 1} = ${kN(celkem)} kN` : `${nPr(prut)} = ${kN(celkem)} kN`}</b></div><p class="souhlas${ok ? '' : ' ne'}">${ok ? `✓ Dílna vypočítala metodou konečných prvků totéž: ${kN(r)} kN.` : `Dílna má ${kN(r)} kN.`}</p>`;
    h += `<p>${d.n.max.v > 50 || d.n.min.v < -50 ? `Tíha P platí pro jeden ze dvou nosníků${m.dyn > 1 ? ' a je v ní dynamický součinitel' : ''}. Kam vozidlo postavit, aby účinek vyšel největší?` : 'Vozidlo tu nic nepřidá, ať stojí kdekoli.'}</p><div class="rada">${d.n.max.v > 50 ? `<button class="tl" data-poloha="${d.n.max.s}">${podpora >= 0 ? `Největší tlak do podpory: ${kN(d.n.max.v)} kN` : `Největší tah: ${kN(d.n.max.v)} kN`}</button>` : ''}${d.n.min.v < -50 ? `<button class="tl" data-poloha="${d.n.min.s}">${podpora >= 0 ? `Největší nadzvednutí: ${kN(d.n.min.v)} kN` : `Největší tlak: ${kN(d.n.min.v)} kN`}</button>` : ''}</div>`; return h;
  }

  function kmitHtml() {
    const m = S.most, k = JSON.stringify([m.uzly, m.pruty, m.kotvy]); if (!tvary || tvary.k !== k) { tvary = { k, t: M.kmitani(m, 3) }; } const t = tvary.t; vid = Math.min(vid, Math.max(0, t.length - 1)); if (!t.length) return hlava() + '<p>Tenhle most nemá co kmitat.</p>' + pata();
    const q = t[vid], sv = t.find(x => x.svisly > 0.5), chodci = m.vozidlo === 'pruvod';
    return hlava() + `<p>Každá konstrukce má tempa, ve kterých se rozhoupe nejsnáz. Tady kmitá prázdný most v rovině nosníku, zpomaleně a mnohokrát zvětšeně.</p><div class="mats" role="group" aria-label="Tvar kmitu">${t.map((x, i) => `<button class="volba" data-tvar="${i}" aria-pressed="${i === vid}">${`${i + 1}. tvar`}<small>${`${cislo(x.f, 1)} Hz`}</small></button>`).join('')}</div>
      <div class="rovnice">${`Kmitů za sekundu: ${cislo(q.f, 2)}`}<br>${`Jeden kmit trvá ${cislo(1000 / q.f, 0)} ms`}<br>${q.svisly > 0.5 ? 'Mostovka kmitá hlavně nahoru a dolů' : 'Mostovka kmitá hlavně podél mostu'}</div>
      <p>Tužší most kmitá rychleji, těžší pomaleji. Zkuste zvýšit nosník a sledujte, co to udělá.</p>${chodci && sv ? `<p>${sv.f < 5 ? `Svislá frekvence ${cislo(sv.f, 1)} Hz je pod 5 Hz, u skutečné lávky by se proto posuzovalo pohodlí chodců. Ti našlapují zhruba dvakrát za sekundu.` : `Svislá frekvence ${cislo(sv.f, 1)} Hz je nad 5 Hz. Chodci našlapují zhruba dvakrát za sekundu, takže most nerozhoupou.`}</p>` : ''}` + pata();
  }

  /* ---------------- ovládání ---------------- */
  function over() {
    const el = [...$('oVyuka').querySelectorAll('[data-odpoved]')], N = typ === 'stycnik' ? data.N : new Map([[prut, data.N]]); let vse = true, rada = '';
    for (const i of el) {
      const v = I18N.precti ? I18N.precti(i.value.replace('−', '-')) : parseFloat(i.value.replace(',', '.').replace('−', '-')), p = N.get(+i.dataset.odpoved) / 1000, tol = Math.max(0.15, Math.abs(p) * 0.02), ok = Number.isFinite(v) && Math.abs(v - p) <= tol; i.classList.toggle('dobre', ok); i.classList.toggle('zle', !ok);
      if (!ok) { vse = false; if (!rada) rada = !Number.isFinite(v) ? 'Doplňte číslo v kilonewtonech.' : Math.abs(v + p) <= tol ? 'Velikost sedí, ale znaménko je obráceně: kladná síla prut natahuje.' : 'Zatím nesedí. Zkontrolujte znaménka a to, že počítáte s čísly z rovnice nahoře.'; }
    }
    if (vse) { pricti('dobre'); odhaleno = typ === 'stycnik' ? 's' + krok : 'p' + podpis; vypis(); Dialog.info('Správně.'); } else { pricti('spatne'); $('ucRada').textContent = I18N.preloz(rada); }
  }
  function dalsi(d) { if (typ !== 'stycnik' || !data) return; const k = Math.max(0, Math.min(data.kroky.length, krok + d)); if (k === krok) return; krok = k; odhaleno = ''; if (krok === data.kroky.length && !data.zbyva.length) pricti('cele'); vypis(); }
  document.addEventListener('click', e => {
    if (!typ) return; let b = e.target.closest('[data-uc]');
    if (b) { const k = b.dataset.uc; if (k === 'dal' || k === 'zpet') { dalsi(k === 'dal' ? 1 : -1); const n = document.querySelector(`[data-uc="${k}"]:not(:disabled)`); if (n) n.focus(); } else if (k === 'overit') over(); else { odhaleno = typ === 'stycnik' ? 's' + krok : 'p' + podpis; vypis(); } return; }
    if ((b = e.target.closest('[data-poloha]'))) { S.podil = Math.max(0, Math.min(1, +b.dataset.poloha / A.rozsah())); A.jenPoloha(); return; }
    if ((b = e.target.closest('[data-tvar]'))) { vid = +b.dataset.tvar; vypis(); A.prekresli(); document.querySelector(`[data-tvar="${vid}"]`).focus(); }
  });
  function otevri(t) { if (S.vybrPrut >= 0 && t !== typ) { prut = S.vybrPrut; podpora = -1; } typ = t; krok = 0; odhaleno = ''; S.vliv = 0; A.srovnejVliv(); A.zastavKresleni(); A.zrusVyber(); if (!post.metody[t]) pricti('', t); A.prepocti(); $('panel').scrollTop = 0; }
  function zavri() { if (!typ) return; typ = null; A.panely(); A.prekresli(); }
  function klik(q) {
    if (typ === 'stycnik' && q.uzel >= 0 && data) { const i = data.kroky.findIndex(k => k.uzel === q.uzel); if (i >= 0) { krok = i + 1; odhaleno = ''; vypis(); } }
    else if ((typ === 'prusek' || typ === 'cara') && q.prut >= 0) { prut = q.prut; podpora = -1; vypis(); } else if (typ === 'cara' && q.uzel >= 0 && A.vyp.st.reakce.some(r => r.uzel === q.uzel)) { podpora = q.uzel; vypis(); }
  }

  /* ---------------- co nakreslit ---------------- */
  function kresba() {
    const m = S.most, st = A.vyp.st; if (typ === 'kmit' || !data || !st || !st.ok) return { sipky: [] }; const rk = r => ({ barva: 'ok', k: 1, text: `${kN(Math.hypot(r[0], r[1]))}` });
    if (typ === 'stycnik') {
      const znam = new Map(); data.kroky.slice(0, krok).forEach((k, i) => { if (i < krok - 1 || !(sam && odhaleno !== 's' + krok)) k.nezname.forEach(q => znam.set(q.prut, q.N)); }); (st.volna || []).forEach(i => znam.set(i, 0)); const sipky = [];
      if (!krok) { data.reakce.R.forEach((r, u) => { if (Math.hypot(...r) > 50) sipky.push(Object.assign({ od: m.uzly[u], F: r }, rk(r))); }); return { sipky, nejF: Math.max(1, ...sipky.map(q => Math.hypot(...q.F))), jasne: new Set(m.pruty.keys()), cisla: new Set(), uzly: true }; }
      const k = data.kroky[krok - 1], b = m.uzly[k.uzel], neve = !znam.has(k.nezname[0].prut); if (Math.hypot(...k.F) > 50) sipky.push({ od: b, F: k.F, barva: 'warn', k: 1, text: kN(Math.hypot(...k.F)) }); if (k.reakce && Math.hypot(...k.reakce) > 50) sipky.push(Object.assign({ od: b, F: k.reakce }, rk(k.reakce)));
      for (const z of [...k.zname, ...(neve ? [] : k.nezname)]) if (Math.abs(z.N) > 50) sipky.push({ od: b, F: [z.N * z.smer[0], z.N * z.smer[1]], barva: z.N > 0 ? 'tah' : 'tlak' });
      return { uzel: k.uzel, poloha: b, sipky, nejF: Math.max(1, ...sipky.map(q => Math.hypot(...q.F))), jasne: new Set(znam.keys()), nezname: neve ? new Set(k.nezname.map(q => q.prut)) : new Set(), cisla: new Set(znam.keys()), hodnoty: znam, uzly: true };
    }
    if (typ === 'prusek') {
      if (!data.ok) return { sipky: [], cisla: new Set([prut]), jasne: new Set([prut]) }; const c = new Set(data.cast), sipky = data.sily.map(q => ({ od: m.uzly[q.uzel], F: q.F, barva: q.druh === 'reakce' ? 'ok' : 'warn', k: 1, text: q.druh === 'reakce' ? kN(Math.hypot(...q.F)) : '' }));
      return { sipky, nejF: Math.max(1, ...sipky.map(q => Math.hypot(...q.F))), rez: data.stredy, bod: data.bod, jasne: new Set([...data.rez, ...m.pruty.map((_, i) => i).filter(i => c.has(m.pruty[i][0]) && c.has(m.pruty[i][1]))]), nezname: new Set([prut]), cisla: sam && odhaleno !== 'p' + podpis ? null : new Set([prut]), hodnoty: new Map([[prut, data.N]]) };
    }
    if (!data.c) return { sipky: [] }; return { sipky: podpora >= 0 ? [{ od: m.uzly[podpora], F: [0, 1], barva: 'ok', k: 1 }] : [], cara: data.c, napravy: data.u.napravy, jasne: podpora >= 0 ? new Set(m.pruty.keys()) : new Set([prut]), nezname: podpora >= 0 ? new Set() : new Set([prut]), cisla: podpora >= 0 ? null : new Set([prut]) };
  }
  function posunuti(cas) { const t = tvary && tvary.t[vid]; if (!t || t.tvar.length !== S.most.uzly.length) return null; const a = S.most.teren.L * 0.045 * (A.klid.matches ? 1 : Math.sin(cas * 4.2)); return t.tvar.map(q => [q[0] * a, q[1] * a]); }
  return { get typ() { return typ; }, get data() { return data; }, get krok() { return krok; }, get prut() { return prut; }, get postup() { return post; }, NAZVY, otevri, zavri, vypis, klik, dalsi, kresba, posunuti };
};
