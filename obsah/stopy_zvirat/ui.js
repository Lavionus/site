/* ============================================================
   stopy_zvirat/ui.js – pohledy Určit, Atlas, Porovnat, Další znamení, Kvíz, tisk a skutečná velikost
   window.STOPY = sdílený stav a pomocníci pro mereni.js a denik.js
   ============================================================ */
(function () {
  'use strict';
  const { DRUHY, ZDROJE, SKUPINY, PROSTREDI, NEROZLISITELNE, najdi } = window.STOPY_DRUHY, J = window.STOPY_JADRO, K = window.STOPY_KRESBY, Z = window.STOPY_ZNAMENI, L = window.STOPY_LISTY, P = window.PAPIR, R = window.STOPY_RADY, N = window.STOPY_NEUPLNA, DE = window.STOPY_DETI;
  const $ = id => document.getElementById(id), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const { cislo, rozsah } = J, n2 = x => Math.round(x * 100) / 100;
  const KLIC = 'webapp_stopy_zvirat', BARVY = ['#c0392b', '#1f5fbf', '#1d8348', '#8e44ad'];
  const PRIKLADY = [
    ['Liška na bahně', { tvar: 'mozoly', delka: 5, sirka: 4, prsty: 4, drapy: 'ano', prostredni: 'pred', krok: 65, krokTyp: 'krok', draha: 'cara', kde: 'pole' }],
    ['Velký pes, nebo vlk?', { tvar: 'mozoly', delka: 9.5, sirka: 8, prsty: 4, drapy: 'ano', krok: 110, krokTyp: 'krok', kde: 'les' }],
    ['Srnec v lese', { tvar: 'kopyto', delka: 4.5, sirka: 3, paspark: 'ne', sparky: 'sevrene', krok: 80, krokTyp: 'krok', kde: 'les' }],
    ['Otisk s paspárky', { tvar: 'kopyto', delka: 7, sirka: 6, paspark: 'ano', kde: 'les' }],
    ['Zajíc na sněhu', { tvar: 'zajic', delka: 13, sirka: 5, draha: 'tvarT', podklad: 'snih', kde: 'pole' }],
    ['Kuna na půdě', { tvar: 'mozoly', delka: 3.8, sirka: 3.3, prsty: 5, drapy: 'ano', draha: 'pary', kde: 'sidlo' }],
    ['Ručička u rybníka', { tvar: 'ruka', delka: 7, sirka: 6.5, prsty: 5, drapy: 'ano', kde: 'voda' }],
    ['Kachna v bahně', { tvar: 'ptak', delka: 5.5, sirka: 5.5, prsty: 3, blana: 'ano', kde: 'voda' }],
    ['Půlka tlapy v blátě', { tvar: 'mozoly', stav: 'castecny', chybi: ['zadek'], delka: 4.5, sirka: 6.5, prsty: 4, drapy: 'ano', kde: 'les' }],
  ];
  const DVOJICE = [['Pes, vlk a liška', ['pes', 'vlk', 'liska']], ['Kočka a rys', ['kocka_domaci', 'rys']], ['Srnec, daněk a jelen', ['srnec', 'danek', 'jelen']], ['Prase a jelen', ['prase', 'jelen']], ['Kuna skalní, kuna lesní a tchoř', ['kuna_skalni', 'kuna_lesni', 'tchor']], ['Vydra a liška', ['vydra', 'liska']], ['Mýval a jezevec', ['myval', 'jezevec']], ['Ondatra, nutrie a bobr', ['ondatra', 'nutrie', 'bobr']], ['Vrána, straka a krkavec', ['vrana', 'straka', 'krkavec']], ['Volavka a čáp', ['volavka', 'cap']]];

  let ulozene = {}; try { ulozene = JSON.parse(localStorage.getItem(KLIC)) || {}; } catch (e) { /* poškozené nastavení */ }
  const platne = (a, m) => Array.isArray(a) ? [...new Set(a.filter(x => najdi(x)))].slice(0, m) : [];
  const cistePletu = P => Object.fromEntries(Object.entries(P).filter(([k, n]) => { const p = k.split('|'); return p.length === 2 && najdi(p[0]) && najdi(p[1]) && Number.isInteger(n) && n > 0 && n < 1e6; }));
  const S = {
    pohled: 'urcit', podklad: ['blato', 'snih', 'pisek', 'obrys'].includes(ulozene.podklad) ? ulozene.podklad : 'blato', pasparky: !!ulozene.pasparky, druh: najdi(ulozene.druh) ? ulozene.druh : 'liska', strana: 'L', draha: null,
    vstup: ulozene.vstup && typeof ulozene.vstup === 'object' && !Array.isArray(ulozene.vstup) ? J.cistyVstup(ulozene.vstup) : Object.assign({}, PRIKLADY[0][1]), porovnat: platne(ulozene.porovnat, 4), cNoha: 'p', cRezim: 'vedle', mm: typeof ulozene.mm === 'number' && ulozene.mm > 1 && ulozene.mm < 20 ? ulozene.mm : null, hrube: ulozene.hrube !== false, kviz: ulozene.kviz && ulozene.kviz.pletu && typeof ulozene.kviz.pletu === 'object' ? { rezim: ['cele', 'poskozene', 'drahy'].includes(ulozene.kviz.rezim) ? ulozene.kviz.rezim : 'cele', pletu: cistePletu(ulozene.kviz.pletu) } : { rezim: 'cele', pletu: {} }, vse: false, sNoha: 'p', skupina: 'psovite',
  };
  if (S.porovnat.length < 2) S.porovnat = ['pes', 'vlk', 'liska'];
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify({ podklad: S.podklad, pasparky: S.pasparky, druh: S.druh, vstup: S.vstup, porovnat: S.porovnat, mm: S.mm, hrube: S.hrube, kviz: S.kviz })); } catch (e) { /* plné úložiště */ } };

  /* ---------- kresby ---------- */
  const paspark = d => d.tvar !== 'kopyto' || d.paspark || S.pasparky ? undefined : false;
  const stopa = (d, noha = 'p', strana = 'L', o) => K.stopa(d, noha, strana, Object.assign({ pasparky: paspark(d) }, o));
  const vnitrek = st => K.svgVnitrek(st, { obrys: S.podklad === 'obrys' });
  const ramec = (b, o = 2) => `${n2(b.x - o)} ${n2(b.y - o)} ${n2(b.w + 2 * o)} ${n2(b.h + 2 * o)}`;
  function ikona(d, noha) { const st = stopa(d, noha); return `<svg viewBox="${ramec(st.obal, st.obal.h * 0.04)}" aria-hidden="true">${K.svgVnitrek(st)}</svg>`; }
  const jenZadni = d => !!d.kresba.z;
  const nohaNazev = (d, n, s) => jenZadni(d) ? (n === 'p' ? 'přední ' : 'zadní ') + (s === 'L' ? 'levá' : 'pravá') : s === 'L' ? 'levá' : 'pravá';
  /** Jedna nebo dvě stopy vedle sebe s kótami a pravítkem ve společném měřítku. */
  function kresbaStop(polozky, o = {}) {
    const H = Math.max(...polozky.map(q => q.st.obal.h)), f = Math.max(2.2, H * 0.036), m = f * 1.1, V = []; let x = 0;
    const dna = Math.max(...polozky.map(q => q.st.obal.y + q.st.obal.h)), vrch = Math.min(...polozky.map(q => q.st.obal.y));
    for (const q of polozky) {
      const b = q.st.obal, M = q.st.mira, sir = Math.max(b.w, f * 9), cx = x + f * 5.4 + (sir - b.w) / 2 - b.x, kx = cx + Math.min(b.x, M.x) - m;
      V.push(`<g transform="translate(${n2(cx)} 0)">${vnitrek(q.st)}</g>`);
      if (o.koty !== false) {
        V.push(`<path class="mer" stroke-width="${n2(f * 0.07)}" d="M${n2(kx)} ${n2(M.y)}V${n2(M.y + M.h)}M${n2(kx - f * 0.35)} ${n2(M.y)}h${n2(f * 0.7)}M${n2(kx - f * 0.35)} ${n2(M.y + M.h)}h${n2(f * 0.7)}M${n2(cx + M.x)} ${n2(dna + m)}h${n2(M.w)}M${n2(cx + M.x)} ${n2(dna + m - f * 0.35)}v${n2(f * 0.7)}M${n2(cx + M.x + M.w)} ${n2(dna + m - f * 0.35)}v${n2(f * 0.7)}"/>`);
        V.push(`<text x="${n2(kx - f * 0.5)}" y="${n2(M.y + M.h / 2 + f * 0.3)}" font-size="${n2(f)}" text-anchor="end">${cislo(M.h / 10)} cm</text><text x="${n2(cx + M.x + M.w / 2)}" y="${n2(dna + m + f * 1.35)}" font-size="${n2(f)}" text-anchor="middle">${cislo(M.w / 10)} cm</text>`);
      }
      V.push(`<text x="${n2(cx + b.x + b.w / 2)}" y="${n2(vrch - f * 0.8)}" font-size="${n2(f)}" font-weight="600" text-anchor="middle">${esc(q.popis)}</text>`);
      x += f * 5.4 + sir + f * 1.6;
    }
    // pravítko: krok podle velikosti
    const kr = [1, 2, 5, 10, 20, 50, 100].find(k => k * 6 >= x * 0.3) || 100, dl = kr * Math.max(2, Math.floor(x * 0.45 / kr)), py = dna + m + f * 3.2, c = []; for (let i = 0; i <= dl; i += kr / (kr >= 10 ? 10 : 1)) c.push(`M${n2(f + i)} ${n2(py)}v${n2(-f * (Math.abs(i / kr - Math.round(i / kr)) < 1e-6 ? 0.6 : 0.3))}`);
    V.push(`<path class="mer" stroke-width="${n2(f * 0.07)}" d="M${n2(f)} ${n2(py)}h${n2(dl)}${c.join('')}"/><text x="${n2(f + dl + f * 0.5)}" y="${n2(py)}" font-size="${n2(f)}">${cislo(dl / 10)} cm</text>`);
    x = Math.max(x, f * 6 + dl);
    return `<svg viewBox="0 ${n2(vrch - f * 2.2)} ${n2(x)} ${n2(py - vrch + f * 3)}">${V.join('')}</svg>`;
  }
  function kresbaDrahy(d, typ) {
    const t = J.draha(d, typ), o = Math.max(t.t * 0.3, 14), H = 2 * (t.t + o), W = t.s1 - t.s0, V = [], G = { p: vnitrek(K.stopa(d, 'p', 'L', { pasparky: !!d.paspark })), z: d.kresba.z ? vnitrek(K.stopa(d, 'z', 'L', { pasparky: !!d.paspark })) : '' };
    if (t.ocasSirka) V.push(`<path d="M${t.ocas.map(q => q.map(n2).join(' ')).join('L')}" fill="none" stroke="var(--k-bl)" stroke-opacity=".6" stroke-linecap="round" stroke-width="${n2(t.ocasSirka)}"/>`);
    for (const [i, q] of t.stopy.entries()) V.push(`<g data-stopa="${i}" transform="translate(${n2(q.s)} ${n2(q.t)}) rotate(${n2(90 + q.uhel)})${q.strana === 'P' ? ' scale(-1 1)' : ''}">${G[q.noha] || G.p}</g>`);
    const f = H * 0.075, kr = [10, 20, 50, 100, 200, 500, 1000].find(k => k > W / 7) || 1000; V.push(`<path class="mer" stroke-width="${n2(H * 0.006)}" d="M${n2(t.s0 + 6)} ${n2(H / 2 - f * 0.6)}h${kr}m0 ${n2(-f * 0.4)}v${n2(f * 0.8)}m${-kr} 0v${n2(-f * 0.8)}"/><text x="${n2(t.s0 + 6 + kr + f * 0.4)}" y="${n2(H / 2 - f * 0.3)}" font-size="${n2(f)}">${kr >= 1000 ? cislo(kr / 1000) + ' m' : cislo(kr / 10) + ' cm'}</text>`);
    return { svg: `<svg viewBox="${n2(t.s0)} ${n2(-H / 2)} ${n2(W)} ${n2(H)}" style="aspect-ratio:${n2(W)}/${n2(H)}">${V.join('')}</svg>`, t, H, W };
  }

  /* ---------- volby ---------- */
  const optDruhy = (prazdny) => (prazdny != null ? `<option value="">${esc(prazdny)}</option>` : '') + SKUPINY.map(([id, n]) => `<optgroup label="${esc(n)}">${DRUHY.filter(d => d.skupina === id).map(d => `<option value="${d.id}">${esc(d.nazev)}</option>`).join('')}</optgroup>`).join('');
  const optPary = (A, prazdny) => (prazdny != null ? `<option value="">${esc(prazdny)}</option>` : '') + A.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('');
  /** Číslo z políčka; smí mít jednotku (převede se na jednotku políčka: cm, nebo mm). „3-4“, „-5“ ani „abc“ číslo není. */
  const cisloZ = (s, o = {}) => { const m = String(s).trim().match(/^(\d+(?:[.,]\d*)?|[.,]\d+)\s*(cm|mm)?$/i); if (!m) return null; const x = parseFloat(m[1].replace(',', '.')) * (!m[2] || m[2].toLowerCase() === (o.mm ? 'mm' : 'cm') ? 1 : o.mm ? 10 : 0.1); return isFinite(x) && (x > 0 || o.nula && x === 0) && x < 1000 ? Math.round(x * 1000) / 1000 : null; };

  /* ---------- Určit ---------- */
  let historie = [JSON.stringify(S.vstup)], hi = 0;
  const zapisHistorii = () => { const t = JSON.stringify(S.vstup); if (t === historie[hi]) return; historie = historie.slice(0, hi + 1).concat(t).slice(-80); hi = historie.length - 1; };
  const JAK = { kopyto: 'Délka spárků bez paspárků, šířka obou spárků dohromady.', mozoly: 'Od špičky prostředních prstů bez drápů po zadní okraj mozolu; šířka v nejširším místě.', ruka: 'Od špičky nejdelšího prstu bez drápu po patu.', zajic: 'Celý chlupatý otisk i s prsty.', ptak: 'I s drápy a zadním prstem.' };
  const neuplna = () => S.vstup.stav === 'castecny' || S.vstup.stav === 'rozmazany', pocty = () => neuplna() ? (S.vstup.tvar === 'ptak' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]) : S.vstup.tvar === 'ptak' ? [3, 4] : [4, 5];
  function otazky() {
    const t = S.vstup.tvar, Q = [];
    if (t !== 'kopyto' && t !== 'zajic') Q.push(['prsty', neuplna() ? 'Kolik prstů je vidět' : 'Počet prstů', pocty().map(x => [x, String(x)])]);
    if (t && t !== 'ptak' && t !== 'kopyto') Q.push(['noha', 'Noha', [['p', 'přední'], ['z', 'zadní']]]);
    if (t !== 'kopyto') Q.push(['drapy', 'Otisky drápů', [['ano', 'ano'], ['ne', 'ne']]]);
    if (t === 'kopyto') Q.push(['paspark', 'Paspárky za spárky', [['ano', 'ano'], ['ne', 'ne']]]);
    if (t === 'ptak') Q.push(['palec', 'Zadní prst', [['dlouhy', 'dlouhý'], ['tecka', 'krátký nebo tečka'], ['ne', 'chybí']]]);
    if (t === 'ptak' || t === 'ruka' || t === 'mozoly') Q.push(['blana', 'Plovací blána', [['ano', 'ano'], ['ne', 'ne']]]);
    for (const k of t === 'kopyto' ? ['patky', 'sparky'] : t === 'ptak' ? ['uhel'] : t === 'mozoly' ? ['prostredni'] : []) Q.push([k, J.ZNAKY[k][0], Object.entries(J.ZNAKY[k][1]).map(([h, q]) => [h, q[0]])]);
    return Q;
  }
  function formUrcit() {
    const v = S.vstup;
    for (const b of $$('#uTvar button')) b.setAttribute('aria-pressed', String(v.tvar === b.dataset.tvar));
    for (const [id, k] of [['uDelka', 'delka'], ['uSirka', 'sirka'], ['uKrok', 'krok'], ['uRozkrok', 'rozkrok']]) if (document.activeElement !== $(id)) $(id).value = v[k] != null ? cislo(v[k], 2) : '';
    $('uKrokTyp').value = v.krokTyp || 'krok'; $('uKde').value = v.kde || ''; $('uDraha').value = v.draha || ''; $('uPodklad').value = v.podklad || ''; $('uStav').value = v.stav || ''; $('uObdobi').value = v.obdobi || '';
    $('uChybi').hidden = v.stav !== 'castecny'; $('uChybi').innerHTML = v.stav === 'castecny' ? `<span class="popisek">Co chybí</span><div class="seg" role="group" aria-label="Co chybí">${Object.entries(J.CHYBI).map(([h, n]) => `<button class="tl" data-chybi="${h}" aria-pressed="${(v.chybi || []).includes(h)}">${n}</button>`).join('')}</div>` : '';
    $('uJak').textContent = neuplna() ? 'Změřte jen to, co je vidět. Míry se berou jako nejmenší možné.' : JAK[v.tvar] || 'Vyberte tvar, který se otisku nejvíc podobá.';
    $('uPodle').innerHTML = otazky().map(([k, n, O]) => `<span class="popisek">${esc(n)}</span><div class="seg" role="group" aria-label="${esc(n)}">${O.map(([h, t]) => `<button class="tl" data-otazka="${k}" data-h="${h}" aria-pressed="${String(v[k]) === String(h)}">${esc(t)}</button>`).join('')}</div>`).join('');
    $$('[data-prikaz=zpet]').forEach(b => { b.disabled = hi === 0; }); $$('[data-prikaz=znovu]').forEach(b => { b.disabled = hi >= historie.length - 1; });
  }
  function zmenVstup(zm, bezHistorie) {
    Object.assign(S.vstup, zm); for (const k of Object.keys(S.vstup)) if (S.vstup[k] == null || S.vstup[k] === '') delete S.vstup[k];
    const povolene = otazky().map(q => q[0]); for (const k of ['prsty', 'noha', 'drapy', 'paspark', 'palec', 'blana', 'patky', 'sparky', 'uhel', 'prostredni']) if (!povolene.includes(k)) delete S.vstup[k];
    if (S.vstup.prsty && !pocty().includes(+S.vstup.prsty)) delete S.vstup.prsty; if (S.vstup.stav !== 'castecny' || S.vstup.chybi && !S.vstup.chybi.length) delete S.vstup.chybi;
    if (!bezHistorie) zapisHistorii(); S.vse = false; uloz(); formUrcit(); vysledek();
  }
  const ZAVER = {
    malo: ['', 'Zatím málo údajů', 'Zadejte aspoň tvar otisku a délku. Čím víc údajů, tím kratší seznam.'],
    nic: ['var', 'Zadání k žádnému druhu úplně nesedí', 'Některý údaj si odporuje. Zkontrolujte míry a počet prstů; otisk může být neúplný nebo rozbředlý. Níže jsou nejbližší druhy.'],
    vice: ['', 'Přichází v úvahu víc druhů', 'Podle těchto údajů se nedá vybrat jeden. Porovnejte první kandidáty a doplňte krok, dráhu nebo další znak.'],
    neuplna: ['', 'Z neúplné stopy jen možnosti', 'Neúplný otisk druh neurčí. Tady jsou zvířata, ke kterým zbytek stopy může patřit, a proč. Hledejte další stopu nebo celou dráhu.'],
    pravdepodobne: ['ok', 'Pravděpodobné určení', 'První druh odpovídá zadání výrazně nejlíp. Ověřte ho ještě podle dráhy a dalších znamení.'],
  };
  /** Krátká bezpečnostní rada; odkaz na zdroj je vždy u ní. */
  const rada = (id, cela) => { const q = R.RADY[id]; if (!q) return ''; return `<div class="rada" data-rada="${id}"><b>⚠️ <span>${esc(q.nadpis)}</span></b>${cela ? `<ul>${q.kroky.map(k => `<li>${esc(k)}</li>`).join('')}</ul><small>${q.zd.map(z => `<a href="${esc(z[1])}" target="_blank" rel="noopener">${esc(z[0])}</a>`).join(', ')}</small>` : `<span>${esc(q.kratce)}</span> <button class="odkaz" data-rady="${id}">Co dělat</button>`}</div>`; };
  function vysledek() {
    const o = J.urci(S.vstup), cast = o.zaver === 'neuplna', q = o.dvojice && !cast ? ['var', 'Tyhle dva druhy odsud rozlišit nejde', o.dvojice.text] : ZAVER[o.zaver], M = cast ? o.kandidati.filter(k => k.mozny) : o.kandidati, pocet = S.vse ? DRUHY.length : cast ? 8 : 6, max = o.kandidati[0].podil || 1;
    const tip = o.udaju > 1 && ['vice', 'neuplna'].includes(o.zaver) ? J.napovi(S.vstup, o).slice(0, 3) : [];
    let h = `<div class="zaver ${q[0]}"><b>${esc(q[1])}</b><span>${esc(q[2])}</span>${cast ? `<p class="pocet"><span>Možných druhů: ${M.length}</span></p>` : ''}${cast && o.dvojice ? `<p>${esc(o.dvojice.text)}</p>` : ''}${tip.length ? `<p><span>Nejvíc teď pomůže:</span> ${tip.map(x => `<span class="tip">${esc(x.t)}</span>`).join(', ')}</p>` : ''}${o.udaju ? `<div class="tlacitka"><button class="tl" data-prikaz="porovnejPrvni">⚖️ Porovnat první tři</button><button class="tl" data-prikaz="urceniDenik">📓 Zapsat do deníku</button></div>` : ''}</div>`;
    if (o.udaju > 1) for (const k of M.slice(0, 3)) if (R.RADY[k.id] && (cast || k.podil > 0.08)) { h += rada(k.id); }
    if (o.udaju) for (const k of (S.vse ? o.kandidati : M).slice(0, pocet)) {
      const d = k.druh, st = stopa(d, k.noha === 'z' && jenZadni(d) ? 'z' : 'p');
      h += `<article class="kand" data-kand="${d.id}"><button class="pod" data-druh="${d.id}" aria-label="${esc(d.nazev)}"><svg viewBox="${ramec(st.obal, st.obal.h * 0.06)}">${vnitrek(st)}</svg></button><div><h3>${esc(d.nazev)}<small>${esc(d.lat)}</small></h3>${cast ? (k.mozny ? '' : '<div class="podil"><span>nesedí</span></div>') : `<div class="podil"><i style="--p:${Math.round(100 * k.podil / max)}%"></i><span>${k.podil >= 0.01 ? Math.round(k.podil * 100) + ' %' : 'pod 1 %'}</span></div>`}<ul>${k.duvody.slice(0, S.vse ? 12 : 8).map(r => `<li class="${r.s}">${esc(r.t)}</li>`).join('')}</ul><div class="tlacitka"><button class="tl" data-druh="${d.id}">Otevřít v atlasu</button></div></div></article>`;
    }
    if (o.udaju && !S.vse) h += `<button class="tl" data-prikaz="vsichni">Zobrazit všech ${DRUHY.length} druhů</button>`;
    $('uVysledek').innerHTML = h; S.urceni = o;
  }

  /* ---------- Atlas ---------- */
  const bezDia = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  function seznam() {
    const q = bezDia($('aHledat').value.trim()); let h = '';
    for (const [id, n, e] of SKUPINY) { const D = DRUHY.filter(d => d.skupina === id && (!q || bezDia([d.nazev, d.lat, n, tr(d.nazev), tr(n)].join(' ')).includes(q))); if (D.length) h += `<div class="skupina">${e} <span>${esc(n)}</span></div>` + D.map(d => `<button class="pol" data-druh="${d.id}" ${d.id === S.druh ? 'aria-current="true"' : ''}>${ikona(d)}<span>${esc(d.nazev)}<small>${d.p ? `${rozsah(d.p.l)} cm` : `${rozsah(d.z.l)} cm`}</small></span></button>`).join(''); }
    $('aSeznam').innerHTML = h || '<p class="prazdno">Žádný druh tomu neodpovídá.</p>';
  }
  const odkazy = Z => Z.map(z => `<a href="${esc(ZDROJE[z][1])}" target="_blank" rel="noopener" title="${esc(ZDROJE[z][0])}">${z}</a>`).join(' ');
  function radekMer(d, n) { const q = d[n], jm = !jenZadni(d) ? 'Stopa' : n === 'p' ? 'Přední stopa' : 'Zadní stopa'; if (!q) return n === 'z' && !jenZadni(d) ? '' : `<tr><th>${jm}</th><td colspan="2">rozměry zdroje neuvádějí</td></tr>`; return `<tr><th>${jm}</th><td><span>délka</span> ${rozsah(q.l)} cm${q.s ? `, <span>šířka</span> ${rozsah(q.s)} cm` : ''}${q.az ? ' <span>(zdroj uvádí jen horní mez)</span>' : ''}</td><td>${odkazy(q.zd)}</td></tr>`; }
  const OCHRANA = ['', 'I. kategorie', 'II. kategorie', 'III. kategorie'], VZACNY = ['', '', 'u nás vzácný', 'velmi vzácný nebo jen zatoulaný'];
  function ochrana(d) {
    const [a, b] = d.ochrana, V = []; if (a) V.push(`<span>Zvláště chráněný od 1. 1. 2027: ${OCHRANA[a]}</span>`); if (b && b !== a) V.push(`<span>Od 1. 1. 2029 zvláště chráněný: ${OCHRANA[b]}</span>`); if (a && !b) V.push('<span>Od 1. 1. 2029 už v seznamu není</span>'); return V.join('');
  }
  function detail() {
    const d = najdi(S.druh); if (!d.drahy.includes(S.draha)) S.draha = d.drahy[0];
    const st = (jenZadni(d) ? ['p', 'z'] : ['p']).map(n => ({ st: stopa(d, n, S.strana), popis: tr(nohaNazev(d, n, S.strana)) })), dr = kresbaDrahy(d, S.draha), odh = d.kresba.odhad;
    $('aDetail').innerHTML = `<button class="tl" id="zpetSeznam" data-prikaz="zpetSeznam" style="margin-bottom:10px">← Všechny druhy</button>
<div class="hlava-druhu"><h2>${esc(d.nazev)}</h2><i>${esc(d.lat)}</i></div>
<div class="stitky">${d.vzacny > 1 ? `<span class="var">${d.hojny ? 'hojný, ale stopy jsou vzácné' : VZACNY[d.vzacny]}</span>` : ''}${ochrana(d)}${d.kde.map(k => `<span>${esc(PROSTREDI.find(p => p[0] === k)[1])}</span>`).join('')}</div>
${R.RADY[d.id] ? rada(d.id, S.radaCela === d.id) : ''}${d.pozor ? `<p class="pozn" style="margin-bottom:8px">${esc(d.pozor)}</p>` : ''}
<div class="nadkresbou"><span class="seg"><button class="tl" data-strana="L" aria-pressed="${S.strana === 'L'}">Levá</button><button class="tl" data-strana="P" aria-pressed="${S.strana === 'P'}">Pravá</button></span><button class="tl" data-prikaz="skutecna">📏 Skutečná velikost</button><button class="tl" data-tisk="karta">🖨 Karta 1:1</button><button class="tl" data-prikaz="porovnejZameny">⚖️ Porovnat se záměnami</button></div>
<div class="pod kresba">${kresbaStop(st)}</div>
<p class="pozn" style="margin-top:6px">${odh ? 'Typická velikost. Míry, které v tabulce chybí, jsou podle poměrů nákresu ve zdroji.' : 'Typická velikost čistého otisku.'}</p>
<div class="sl2"><div><h3>Rozměry</h3><table>${radekMer(d, 'p')}${radekMer(d, 'z')}${d.krok ? `<tr><th>${d.krok.typ === 'skok' ? 'Skok' : 'Krok'}</th><td>${rozsah(d.krok.cm)} cm${d.krok.nejasne ? ' <span>(zdroj neuvádí, jak ho měřil)</span>' : ''}</td><td>${odkazy(d.krok.zd)}</td></tr>` : ''}${d.rozkrok ? `<tr><th>Rozkrok</th><td>${rozsah(d.rozkrok.cm)} cm</td><td>${odkazy(d.rozkrok.zd)}</td></tr>` : ''}</table></div>
<div><h3>Podle čeho poznat</h3><ul class="odr">${d.znaky.map(z => `<li>${esc(z)}</li>`).join('')}</ul></div></div>
<h3>Stopní dráha</h3><div class="nadkresbou seg">${d.drahy.map(t => `<button class="tl" style="flex:none" data-draha="${t}" aria-pressed="${t === S.draha}">${esc(J.DRAHY[t])}</button>`).join('')}</div>
<div id="aAnim"></div><div class="pod draha" id="aDraha">${dr.svg}</div><div id="aRozbor"></div><p class="pozn" style="margin-top:6px"><span>${esc(J.DRAHY_VYSVETLENI[S.draha])}</span> ${dr.t.zdroj ? 'Zvíře jde doprava.' : 'Zvíře jde doprava. Rozestupy jsou orientační, zdroje délku kroku neuvádějí.'}</p>
<div class="sl2"><div><h3>S čím se plete</h3>${d.zameny.map(([id, t]) => `<button class="zamena" data-zamena="${id}"><b>${esc(najdi(id).nazev)}</b><br><span>${esc(t)}</span></button>`).join('')}</div>
<div>${d.trus || d.stopy ? '<h3>Další znamení</h3>' : ''}${d.trus ? `<p class="pozn"><b>Trus:</b> <span>${esc(d.trus)}</span></p>` : ''}${d.stopy ? `<p class="pozn" style="margin-top:6px">${esc(d.stopy)}</p>` : ''}${R.SEZONA[d.id] ? `<p class="pozn" style="margin-top:6px"><b>Během roku:</b> ${Object.entries(R.SEZONA[d.id]).map(([o, q]) => `<span>${esc(R.OBDOBI.find(p => p[0] === o)[1])}</span>: <span>${esc(q[1])}</span>`).join('; ')}</p>` : ''}${R.MLADATA_U.includes(d.id) ? rada('mladata', S.radaCela === 'mladata') : ''}
<h3>Zdroje druhu</h3><p class="pozn">${[...new Set([].concat(d.p ? d.p.zd : [], d.z ? d.z.zd : [], d.krok ? d.krok.zd : [], d.zdZ))].map(z => `<a href="${esc(ZDROJE[z][1])}" target="_blank" rel="noopener">${z}</a> – <span>${esc(ZDROJE[z][0])}</span>`).join('<br>')}</p></div></div>`;
    $('p-atlas').dataset.detail = S.detail ? '1' : '0'; for (const b of $$('#aSeznam .pol')) b.toggleAttribute('aria-current', b.dataset.druh === d.id), b.dataset.druh === d.id && b.setAttribute('aria-current', 'true');
    if (window.STOPY.poDetailu) window.STOPY.poDetailu(d, S.draha, dr);
  }
  function ukazDruh(id) { S.druh = id; S.draha = null; S.detail = true; S.radaCela = null; uloz(); if (S.pohled !== 'atlas') prepni('atlas'); else detail(); $('aDetail').scrollTop = 0; if (innerWidth <= 860) scrollTo(0, 0); location.replace('#druh=' + id); }

  /* ---------- Porovnat ---------- */
  function porovnat() {
    const D = S.porovnat.map(najdi), noha = d => S.cNoha === 'z' && jenZadni(d) ? 'z' : 'p';
    $$('#cNoha .tl').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S.cNoha))); $$('#cRezim .tl').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S.cRezim)));
    $('cCipy').innerHTML = D.map((d, i) => `<span class="cip"><i style="background:${BARVY[i]}"></i><span>${esc(d.nazev)}</span>${D.length > 1 ? `<button data-odeber="${d.id}" aria-label="Odebrat">✕</button>` : ''}</span>`).join('') + (D.length < 4 ? `<select id="cPridat" aria-label="Přidat druh">${optDruhy('+ Přidat druh')}</select>` : '');
    const Q = D.map(d => ({ d, st: stopa(d, noha(d)), popis: tr(d.nazev) }));
    let k;
    if (S.cRezim === 'vedle') k = `<div class="pod vedle">${kresbaStop(Q)}</div>`;
    else {   // přes sebe: zadní okraje mozolů na společné lince
      const y0 = q => q.st.mira.y + q.st.mira.h, B = Q.map(q => ({ x: q.st.obal.x, y: q.st.obal.y - y0(q), w: q.st.obal.w, h: q.st.obal.h })), b = { x: Math.min(...B.map(q => q.x)), y: Math.min(...B.map(q => q.y)) }; b.w = Math.max(...B.map(q => q.x + q.w)) - b.x; b.h = Math.max(...B.map(q => q.y + q.h)) - b.y;
      k = `<div class="pod vedle" style="--k-pod:#fff"><svg viewBox="${ramec(b, b.h * 0.05)}">${Q.map((q, i) => `<g transform="translate(0 ${n2(-y0(q))})">${q.st.prvky.map(p => `<path d="${K.cesta(p.body)}" fill="${BARVY[i]}" fill-opacity="${p.typ === 'srst' || p.typ === 'blana' ? 0.05 : 0.2}" stroke="${BARVY[i]}" stroke-width="${n2(b.h * 0.004)}"/>`).join('')}</g>`).join('')}</svg></div>`;
    }
    const R = (n, f) => `<tr><th>${n}</th>${D.map(d => `<td>${f(d)}</td>`).join('')}</tr>`, mer = (d, n) => { const q = d[n]; return q ? `${rozsah(q.l)}${q.s ? ' × ' + rozsah(q.s) : ''} cm` : '–'; };
    const dv = NEROZLISITELNE.filter(([I]) => I.every(i => S.porovnat.includes(i)));
    $('cObsah').innerHTML = dv.map(q => `<div class="zaver var"><b>Podle jedné stopy to nejde poznat</b><span>${esc(q[1])}</span></div>`).join('') + k + `<p class="pozn" style="margin:6px 0 12px">${S.cRezim === 'vedle' ? 'Všechny kresby jsou ve stejném měřítku.' : 'Kresby mají stejné měřítko a společný zadní okraj.'}</p><div class="posun"><table class="rozdil"><tr><th></th>${D.map(d => `<th><button class="zamena" style="border:0;padding:0" data-druh="${d.id}"><b>${esc(d.nazev)}</b></button></th>`).join('')}</tr>${R('Přední stopa', d => mer(d, 'p'))}${D.some(jenZadni) ? R('Zadní stopa', d => jenZadni(d) ? mer(d, 'z') : '<span>stejná</span>') : ''}${R('Krok nebo skok', d => d.krok ? `${rozsah(d.krok.cm)} cm${d.krok.typ === 'skok' ? ' <span>(skok)</span>' : ''}` : '–')}${R('Prsty', d => d.prsty.z && d.prsty.z !== d.prsty.p ? `<span>vpředu</span> ${d.prsty.p}, <span>vzadu</span> ${d.prsty.z}` : String(d.prsty.p))}${R('Drápy v otisku', d => ({ ano: 'ano', ne: 'ne', zridka: 'výjimečně' }[d.drapy]))}${R('Obvyklá dráha', d => esc(J.DRAHY[d.drahy[0]]))}${R('Znaky', d => `<ul class="odr">${d.znaky.map(z => `<li>${esc(z)}</li>`).join('')}</ul>`)}</table></div>`;
  }

  /* ---------- Další znamení ---------- */
  function znameni() {
    let x = 0, y = 34, r = 0; const T = [], W = 330;
    for (const [id, tvar, l, w, jm] of Z.TRUS) { const s = Math.max(l, 24) + 9, h = w + 18; if (x + s > W) { x = 0; y += r; r = 0; } T.push([x + s / 2, y, id, tvar, l, w, jm]); x += s; r = Math.max(r, h + 6); }
    let radky = {}; for (const t of T) radky[t[1]] = Math.max(radky[t[1]] || 0, t[5]); let yy = 0; const Y = {}; for (const k of Object.keys(radky).map(Number).sort((a, b) => a - b)) { Y[k] = yy + radky[k] / 2 + 5; yy += radky[k] + 19; }
    const trus = `<svg viewBox="0 0 ${W} ${yy + 16}">${T.map(t => `<g class="tv" data-druh="${t[2]}" style="cursor:pointer" transform="translate(${n2(t[0])} ${n2(Y[t[1]])})">${Z.trusTvar(t[3], t[4], t[5])}</g><text x="${n2(t[0])}" y="${n2(Y[t[1]] + radky[t[1]] / 2 + 8)}" text-anchor="middle">${esc(tr(t[6]))}</text>`).join('')}<path d="M6 ${yy + 8}h50m0 -2v4m-50 0v-4" stroke="#333" stroke-width=".5" fill="none"/><text x="60" y="${yy + 10}">5 cm</text></svg>`;
    $('zObsah').innerHTML = `<h2>Další pobytová znamení</h2><p class="pozn" style="margin-top:4px">Šišky, oříšky, okus, nory a trus často určí zvíře spolehlivěji než jedna stopa.</p>` + Z.ZNAMENI.map(s => `<h3>${esc(s.sekce)}</h3>${s.uvod ? `<p class="pozn" style="margin-bottom:8px">${esc(s.uvod)}</p>` : ''}<div class="zn-mriz">${s.polozky.map(p => `<div class="zn-karta" id="${p.id}"><div class="zn-obr">${p.svg}</div><h4>${esc(p.nazev)}</h4><p>${esc(p.text)}</p>${p.druhy.length ? `<div class="tlacitka">${p.druhy.map(id => `<button class="tl" data-druh="${id}">${esc(najdi(id).nazev)}</button>`).join('')}</div>` : ''}<span class="zd">${odkazy(p.zd)}</span></div>`).join('')}</div>`).join('') + `<h3>Trus ve stejném měřítku</h3><p class="pozn" style="margin-bottom:8px">Typický tvar a horní velikost podle Stopařského minima. Barva a tvar se mění s potravou. Trusu se nedotýkejte holou rukou.</p><div class="zn-karta"><div class="zn-obr trus">${trus}</div></div>`;
  }

  /* ---------- Kvíz ---------- */
  const michej = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let kv = null;
  /** Druhy, které se od sebe poznat nedají, se nikdy nenabídnou v jedné otázce. */
  const nejde = (a, b) => NEROZLISITELNE.some(([I]) => I.includes(a) && I.includes(b));
  const K_REZIMY = [['cele', 'Celé stopy'], ['poskozene', 'Poškozené'], ['drahy', 'Dráhy']], POSK = Object.keys(N.TYPY);
  function novaOtazka(d) {
    const rez = S.kviz.rezim, o = { d, rez, noha: jenZadni(d) && Math.random() < 0.5 ? 'z' : 'p', strana: Math.random() < 0.5 ? 'L' : 'P', odp: null }, nahodne = michej(DRUHY.map(x => x.id)); let smi = () => true;
    if (rez === 'poskozene') {   // nabídnou se jen druhy, ke kterým zbytek stopy opravdu patřit nemůže; ostatní možné se vypíšou po odpovědi
      o.st = N.poskod(stopa(d, o.noha, o.strana, { pasparky: d.paspark ? undefined : false }), POSK[Math.floor(Math.random() * POSK.length)], Math.random);
      const v = N.vstup(d, o.st); v.stav = v.stav === 'cely' ? 'castecny' : v.stav; const K1 = J.urci(v).kandidati, M = new Set(K1.filter(k => k.mozny).map(k => k.id)); smi = id => !M.has(id); o.mozne = K1.filter(k => k.mozny && k.id !== d.id).slice(0, 6).map(k => k.id);
    } else if (rez === 'drahy') { const t = J.draha(d); smi = id => { const x = najdi(id), q = J.draha(x), p = q.S / t.S; return J.DRAHA_TYP[x.drahy[0]] !== J.DRAHA_TYP[d.drahy[0]] || p > 2 || p < 0.5; }; }
    const bl = michej(d.zameny.map(z => z[0])).concat(michej(DRUHY.filter(x => x.tvar === d.tvar).map(x => x.id)), nahodne), V = [d.id]; for (const id of bl) if (V.length < 4 && !V.some(x => x === id || nejde(x, id)) && smi(id)) V.push(id);
    o.volby = michej(V); return o;
  }
  function kvizStart() { const P0 = michej(DRUHY.filter(d => d.vzacny < 3 && (S.kviz.rezim !== 'drahy' || d.krok))), slabe = Object.keys(S.kviz.pletu).sort((a, b) => S.kviz.pletu[b] - S.kviz.pletu[a]).slice(0, 3).map(k => k.split('|')[0]), M = P0.filter(d => slabe.includes(d.id)).concat(P0.filter(d => !slabe.includes(d.id))).slice(0, 10); kv = { otazky: michej(M).map(novaOtazka), i: 0, dobre: 0 }; kviz(); }
  /** Co se uživateli plete nejčastěji (skutečný druh | odpověď). */
  const pletu = () => Object.entries(S.kviz.pletu).map(([k, n]) => [k.split('|').map(najdi), n]).filter(([p, n]) => p.length === 2 && p[0] && p[1] && n > 0).sort((a, b) => b[1] - a[1]);
  function kviz() {
    $('kRezim').innerHTML = K_REZIMY.map(([k, n]) => `<button class="tl" data-krezim="${k}" aria-pressed="${S.kviz.rezim === k}">${n}</button>`).join('');
    const Q = pletu(); $('kPletu').innerHTML = Q.length ? `<h3>Co se vám plete</h3>${Q.slice(0, 5).map(([p, n]) => `<button class="zamena" data-dvojka="${p[0].id},${p[1].id}"><b>${esc(p[0].nazev)}</b> × <b>${esc(p[1].nazev)}</b> <span>(${n}×)</span></button>`).join('')}<div class="tlacitka"><button class="tl" data-prikaz="kvizVymaz">Vymazat přehled chyb</button></div>` : '';
    if (!kv) return kvizStart(); const o = kv.otazky[kv.i];
    if (!o) { $('kObsah').innerHTML = `<div class="prazdno"><h2>${kv.dobre} / 10</h2><p>${kv.dobre >= 9 ? 'Výborně, v terénu se neztratíte.' : kv.dobre >= 6 ? 'Dobrý výsledek. Podobné druhy najdete v Porovnání.' : 'Projděte si Atlas a zkuste to znovu.'}</p><div class="tlacitka" style="justify-content:center"><button class="tl hlavni-tl" data-prikaz="kvizZnovu">Nový kvíz</button></div>${kv.otazky.filter(q => q.odp !== q.d.id).map(q => `<button class="tl" style="margin:3px" data-druh="${q.d.id}">${esc(q.d.nazev)}</button>`).join('')}</div>`; return; }
    const obr = o.rez === 'drahy' ? kresbaDrahy(o.d).svg : kresbaStop([{ st: o.st || stopa(o.d, o.noha, o.strana), popis: jenZadni(o.d) && !o.st ? tr(o.noha === 'p' ? 'přední' : 'zadní') : '' }]);
    $('kObsah').innerHTML = `<h2>${o.rez === 'drahy' ? 'Kdo tudy šel?' : 'Čí je to stopa?'}</h2><p class="pozn" style="margin:4px 0 10px"><span>Otázka ${kv.i + 1} z 10</span> · <span>správně ${kv.dobre}</span>${o.st ? ` · <span>${N.TYPY[o.st.typ]}</span>` : ''}</p><div class="pod${o.rez === 'drahy' ? ' kdraha' : ''}">${obr}</div><div class="volby">${o.volby.map(id => `<button class="volba ${o.odp ? id === o.d.id ? 'dobre' : id === o.odp ? 'spatne' : '' : ''}" data-odpoved="${id}" ${o.odp ? 'disabled' : ''}>${esc(najdi(id).nazev)}</button>`).join('')}</div>${o.odp ? `<div class="zaver ${o.odp === o.d.id ? 'ok' : 'var'}" style="margin-top:12px"><b>${o.odp === o.d.id ? 'Správně' : 'Tentokrát ne'}</b><span>${esc(o.d.nazev)}</span>: <span>${esc(o.rez === 'drahy' ? J.DRAHY_VYSVETLENI[o.d.drahy[0]] : o.d.znaky[0])}</span>${o.mozne && o.mozne.length ? `<p class="pozn"><span>Takový zbytek stopy by ale mohl patřit i jiným:</span> ${o.mozne.map(id => `<span>${esc(najdi(id).nazev)}</span>`).join(', ')}</p>` : ''}<div class="tlacitka"><button class="tl hlavni-tl" data-prikaz="kvizDal">Další</button><button class="tl" data-druh="${o.d.id}">Otevřít v atlasu</button></div></div>` : ''}`;
  }

  /* ---------- tisk a vývoz kreseb ---------- */
  const skript = src => new Promise((ok, ne) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ne(new Error(src)); document.head.appendChild(s); });
  function stahni(data, jmeno, typ) { const b = data instanceof Blob ? data : new Blob([data], { type: typ }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = jmeno; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
  function archy() {
    const co = $('tCo').value, o = { pasparky: S.pasparky };
    if (co === 'karta') return L.karta(najdi($('tDruh').value), o); if (co === 'porovnani') return L.prehled(S.porovnat.map(najdi), Object.assign({ nazev: 'Porovnání stop' }, o));
    if (co === 'deti') return DE.listy($('tList').value, { cislo: Math.max(1, Math.min(9999, Math.round(+$('tCislo').value) || 1)), tezke: $('tTezke').checked, reseni: $('tReseni').checked });
    if (co === 'zaznam') return L.zaznam(); const s = SKUPINY.find(q => q[0] === $('tSkup').value); return L.prehled(DRUHY.filter(d => !s || d.skupina === s[0]), Object.assign({ nazev: s ? s[1] : 'Všechny druhy', poVysce: true }, o));
  }
  function tiskNahled() { const co = $('tCo').value; $('tDruhObal').hidden = co !== 'karta'; $('tSkupObal').hidden = co !== 'prehled'; $('tDetiObal').hidden = co !== 'deti'; $('tDeti2').hidden = co !== 'deti'; $('tPozn').hidden = co === 'deti' && $('tList').value !== 'zmer'; const q = P.prehled(archy(), innerWidth < 600 ? { sloupcu: 2 } : {}); $('tiskNahled').innerHTML = `<svg viewBox="0 0 ${q.w} ${q.h}" font-family="Liberation Sans, Arial, sans-serif">${q.svg}</svg>`; }
  function otevriTisk(co) { $('tCo').value = co; $('tDruh').value = S.druh; $('tSkup').value = najdi(S.druh).skupina; $('tiskDlg').showModal(); tiskNahled(); }
  async function vystup(jak) {
    const A = archy(), co = $('tCo').value, jm = 'stopy_' + (co === 'karta' ? $('tDruh').value : co === 'prehled' ? $('tSkup').value || 'vse' : co === 'deti' ? 'deti_' + $('tList').value + '_' + $('tCislo').value : co);
    if (jak === 'tisk') return P.tiskni(A, tr('Stopy zvířat'));
    if (jak === 'svg') return A.forEach((a, i) => stahni(P.svg(a), jm + (A.length > 1 ? '_' + (i + 1) : '') + '.svg', 'image/svg+xml'));
    if (jak === 'png') { for (const [i, a] of A.entries()) { const u = URL.createObjectURL(new Blob([P.svg(a, { papir: '#ffffff' })], { type: 'image/svg+xml' })), im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = Math.round(a.w * 300 / 25.4); c.height = Math.round(a.h * 300 / 25.4); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); stahni(await new Promise(r => c.toBlob(r, 'image/png')), jm + (A.length > 1 ? '_' + (i + 1) : '') + '.png'); } return; }
    try { if (!window.jspdf) await skript('lib/jspdf.umd.min.js'); if (!(window.FONTY_JS || {})['LiberationSans-Regular.ttf']) await skript('stitky_panely/fonty/LiberationSans-Regular.ttf.js').catch(() => {}); stahni(P.pdf(window.jspdf.jsPDF, A, { pismo: (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] }).output('blob'), jm + '.pdf'); } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit. Zkuste Tisk a uložení do PDF.'); }
  }

  /* ---------- skutečná velikost ---------- */
  const mmPx = () => S.mm || 96 / 25.4;
  function skutecna() {
    const d = najdi(S.druh); if (S.sNoha === 'z' && !jenZadni(d)) S.sNoha = 'p'; $('sDruh').value = d.id; $('sNoha').hidden = !jenZadni(d); $$('#sNoha .tl').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === S.sNoha)));
    const st = stopa(d, S.sNoha, S.strana), b = st.obal, o = 6, k = mmPx();
    $('skutPlocha').innerHTML = `<svg width="${n2((b.w + 2 * o) * k)}" height="${n2((b.h + 2 * o) * k)}" viewBox="${ramec(b, o)}">${vnitrek(st)}</svg>`;
    $('sKarta').style.width = 85.6 * k + 'px'; $('sPosuv').value = k; $('sStav').textContent = S.mm ? 'Měřítko displeje je nastavené.' : 'Měřítko displeje zatím nastavené není, velikost je jen přibližná.';
  }

  /* ---------- přepínání, nabídky, události ---------- */
  const KRESLI = { urcit: () => { formUrcit(); vysledek(); }, atlas: () => { seznam(); detail(); }, porovnat, znameni, kviz };
  function prepni(p) {
    if (!$('p-' + p)) return; S.pohled = p; for (const e of $$('.pohled')) e.hidden = e.id !== 'p-' + p;
    for (const b of $$('#zalozky button')) { const a = b.dataset.pohled === p; b.setAttribute('aria-selected', String(a)); b.tabIndex = a ? 0 : -1; if (a) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    if (KRESLI[p]) KRESLI[p](); document.dispatchEvent(new CustomEvent('stopy-pohled', { detail: p }));
  }
  function prekresli() { document.body.dataset.podklad = S.podklad; $$('[data-podkl]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.podkl === S.podklad))); $$('[data-prikaz=pasparky]').forEach(b => b.setAttribute('aria-pressed', String(S.pasparky))); $$('[data-prikaz=hrube]').forEach(b => b.setAttribute('aria-pressed', String(S.hrube))); if (KRESLI[S.pohled]) KRESLI[S.pohled](); }
  function zavriNabidky() { $$('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); $$('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  function otevriNabidku(m, b) { zavriNabidky(); m.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(), s = m.getBoundingClientRect(); m.style.left = Math.max(6, Math.min(r.left, innerWidth - s.width - 6)) + 'px'; m.style.top = Math.max(6, Math.min(r.bottom + 4, innerHeight - s.height - 6)) + 'px'; const f = m.querySelector('.tl'); if (f) f.focus(); }
  const PRIKAZY = {
    napoveda: () => $('napDlg').showModal(), skutecna: () => { $('skutDlg').showModal(); skutecna(); }, pasparky: () => { S.pasparky = !S.pasparky; uloz(); prekresli(); },
    zpet: () => { if (hi > 0) { S.vstup = JSON.parse(historie[--hi]); uloz(); prekresli(); } }, znovu: () => { if (hi < historie.length - 1) { S.vstup = JSON.parse(historie[++hi]); uloz(); prekresli(); } },
    vymaz: () => { S.vstup = {}; zmenVstup({}); }, vsichni: () => { S.vse = true; vysledek(); }, porovnejPrvni: () => { S.porovnat = S.urceni.kandidati.slice(0, 3).map(k => k.id); uloz(); prepni('porovnat'); },
    porovnejZameny: () => { S.porovnat = [S.druh].concat(najdi(S.druh).zameny.map(z => z[0])).slice(0, 4); uloz(); prepni('porovnat'); }, zpetSeznam: () => { S.detail = false; $('p-atlas').dataset.detail = '0'; scrollTo(0, 0); },
    kvizVymaz: () => { S.kviz.pletu = {}; uloz(); kviz(); }, jineZadani: () => { $('tCislo').value = 1 + Math.floor(Math.random() * 999); tiskNahled(); },
    kvizZnovu: kvizStart, kvizDal: () => { kv.i++; kviz(); }, hrube: () => { S.hrube = !S.hrube; uloz(); prekresli(); },
  };
  document.addEventListener('click', e => {
    const t = s => e.target.closest(s); let b;
    if ((b = t('[data-nabidka]'))) { const m = $(b.dataset.nabidka), byla = !m.hidden; if (byla) zavriNabidky(); else otevriNabidku(m, b); return; }
    if (t('.nabidka .prep') == null) zavriNabidky();
    if (t('[data-zavri]')) { const d = t('dialog'); if (d.zavri) d.zavri(); else d.close(); } else if (e.target.matches('dialog.okno') && e.target.id !== 'nalezDlg') e.target.close();
    else if ((b = t('[data-prikaz]'))) { const f = PRIKAZY[b.dataset.prikaz]; if (f) f(b); }
    else if ((b = t('#zalozky [data-pohled]'))) { S.detail = false; prepni(b.dataset.pohled); history.replaceState(null, '', '#' + b.dataset.pohled); }
    else if ((b = t('[data-tvar]'))) zmenVstup({ tvar: S.vstup.tvar === b.dataset.tvar ? null : b.dataset.tvar });
    else if ((b = t('[data-otazka]'))) { const h = b.dataset.otazka === 'prsty' ? +b.dataset.h : b.dataset.h; zmenVstup({ [b.dataset.otazka]: S.vstup[b.dataset.otazka] === h ? null : h }); }
    else if ((b = t('[data-chybi]'))) { const c = S.vstup.chybi || [], x = b.dataset.chybi; zmenVstup({ chybi: c.includes(x) ? c.filter(q => q !== x) : c.concat(x) }); const n = document.querySelector(`[data-chybi="${x}"]`); if (n) n.focus(); }
    else if ((b = t('[data-rady]'))) { const k = b.dataset.rady; if (S.pohled === 'atlas') { S.radaCela = k; detail(); } else { prepni('zasady'); history.replaceState(null, '', '#zasady'); const e = $('rady-' + k); if (e) e.scrollIntoView({ block: 'center' }); } }
    else if ((b = t('[data-krezim]'))) { S.kviz.rezim = b.dataset.krezim; uloz(); kvizStart(); const n = document.querySelector(`[data-krezim="${S.kviz.rezim}"]`); if (n) n.focus(); }
    else if ((b = t('[data-dvojka]'))) { S.porovnat = b.dataset.dvojka.split(','); uloz(); prepni('porovnat'); }
    else if ((b = t('[data-priklad]'))) { S.vstup = Object.assign({}, PRIKLADY[+b.dataset.priklad][1]); zmenVstup({}); }
    else if ((b = t('[data-podkl]'))) { S.podklad = b.dataset.podkl; uloz(); prekresli(); }
    else if ((b = t('[data-tisk]'))) otevriTisk(b.dataset.tisk); else if ((b = t('[data-vystup]'))) vystup(b.dataset.vystup);
    else if ((b = t('[data-strana]'))) { S.strana = b.dataset.strana; detail(); } else if ((b = t('[data-draha]'))) { S.draha = b.dataset.draha; detail(); }
    else if ((b = t('[data-zamena]'))) { S.porovnat = [S.druh, b.dataset.zamena]; uloz(); prepni('porovnat'); }
    else if ((b = t('[data-odeber]'))) { S.porovnat = S.porovnat.filter(x => x !== b.dataset.odeber); uloz(); porovnat(); }
    else if ((b = t('[data-dvojice]'))) { S.porovnat = DVOJICE[+b.dataset.dvojice][1].slice(); uloz(); porovnat(); }
    else if ((b = t('#cNoha .tl'))) { S.cNoha = b.dataset.v; porovnat(); } else if ((b = t('#cRezim .tl'))) { S.cRezim = b.dataset.v; porovnat(); } else if ((b = t('#sNoha .tl'))) { S.sNoha = b.dataset.v; skutecna(); }
    else if ((b = t('#sKalTl'))) { $('sKal').hidden = !$('sKal').hidden; b.setAttribute('aria-expanded', String(!$('sKal').hidden)); }
    else if ((b = t('[data-odpoved]'))) { const o = kv.otazky[kv.i]; if (o.odp) return; o.odp = b.dataset.odpoved; if (o.odp === o.d.id) kv.dobre++; else { const k = o.d.id + '|' + o.odp; S.kviz.pletu[k] = (S.kviz.pletu[k] || 0) + 1; } if (o.odp === o.d.id) for (const k of Object.keys(S.kviz.pletu)) if (k.startsWith(o.d.id + '|') && --S.kviz.pletu[k] <= 0) delete S.kviz.pletu[k]; uloz(); kviz(); }
    else if ((b = t('[data-druh]'))) ukazDruh(b.dataset.druh);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') zavriNabidky();
    if ((e.ctrlKey || e.metaKey) && S.pohled === 'urcit' && !document.querySelector('dialog[open]')) { const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); if (document.activeElement.blur) document.activeElement.blur(); PRIKAZY.zpet(); } else if (k === 'y' || k === 'z' && e.shiftKey) { e.preventDefault(); PRIKAZY.znovu(); } }
    const z = e.target.closest('#zalozky button'); if (z && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const B = $$('#zalozky button'), j = (B.indexOf(z) + (e.key === 'ArrowRight' ? 1 : B.length - 1)) % B.length; B[j].click(); B[j].focus(); }
    const n = e.target.closest('.nabidka'); if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const B = $$('.tl', n), j = (B.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : B.length - 1)) % B.length; B[j].focus(); }
  });
  addEventListener('resize', zavriNabidky);

  /* ---------- naplnění a start ---------- */
  const VZOR = { kopyto: ['jelen', 'spárky'], mozoly: ['liska', 'mozoly'], ruka: ['potkan', 'ručka'], zajic: ['zajic', 'chlupatá'], ptak: ['jerabek', 'ptačí'] };
  $('uTvar').innerHTML = Object.entries(VZOR).map(([t, [id, n]]) => `<button data-tvar="${t}" title="${esc(J.TVARY[t])}">${(() => { const d = najdi(id), st = K.stopa(d, 'p', 'L', { pasparky: false }); return `<svg viewBox="${ramec(st.obal, st.obal.h * 0.03)}" aria-hidden="true">${K.svgVnitrek(st)}</svg>`; })()}<span>${n}</span></button>`).join('');
  $('uKde').innerHTML = optPary(PROSTREDI, 'nevím'); $('uObdobi').innerHTML = optPary(R.OBDOBI, 'nevím'); $('tList').innerHTML = optPary(DE.LISTY); $('oRady').innerHTML = Object.keys(R.RADY).map(k => `<div id="rady-${k}">${rada(k, true)}</div>`).join('');
  const POCET = $('nPocet'); if (POCET) POCET.textContent = `${DRUHY.length} druhů s kresbou přední a zadní nohy, rozměry, pohyblivou dráhou a zdroji. 1:1 stopu ukáže Skutečná velikost nebo tisk.`; $('uDraha').innerHTML = optPary(Object.entries(J.DRAHY_POPIS), 'nevím');
  $('nabPriklad').innerHTML = PRIKLADY.map((p, i) => `<button class="tl" data-priklad="${i}">${esc(p[0])}</button>`).join(''); $('nabDvojice').innerHTML = DVOJICE.map((p, i) => `<button class="tl" data-dvojice="${i}">${esc(p[0])}</button>`).join('');
  $('tDruh').innerHTML = $('sDruh').innerHTML = optDruhy(); $('tSkup').innerHTML = optPary(SKUPINY.map(s => [s[0], s[1]]), 'Všechny druhy');
  $('oZdroje').innerHTML = Object.entries(ZDROJE).map(([k, z]) => `<li><b>${k}</b> – <a href="${esc(z[1])}" target="_blank" rel="noopener">${esc(z[0])}</a></li>`).join('') + R.ZDROJE_SEZONY.map(z => `<li><a href="${esc(z[1])}" target="_blank" rel="noopener">${esc(z[0])}</a></li>`).join('') + '<li>M. Hildebrand: The Quadrupedal Gaits of Vertebrates, <a href="https://doi.org/10.2307/1311182" target="_blank" rel="noopener">BioScience 1989</a>; J. J. Robilliard a kol.: Gait characterisation and classification in horses, <a href="https://doi.org/10.1242/jeb.02611" target="_blank" rel="noopener">JEB 2007</a> – <span>pořadí nohou v chodech</span></li><li>ČNB a ECB – <span>průměry mincí</span></li><li><a href="https://svs.gov.cz/zdravi-zvirat/vzteklina/" target="_blank" rel="noopener">Státní veterinární správa: vzteklina</a>, <a href="https://szu.gov.cz/temata-zdravi-a-bezpecnosti/a-z-infekce/e/echinokokoza/zakladni-informace/" target="_blank" rel="noopener">Státní zdravotní ústav: echinokokóza</a>, <a href="https://szu.gov.cz/temata-zdravi-a-bezpecnosti/a-z-infekce/l/lymeska-borrelioza/zakladni-informace/" target="_blank" rel="noopener">lymeská borrelióza a klíšťata</a></li>';
  let casovac = 0;
  for (const [id, k] of [['uDelka', 'delka'], ['uSirka', 'sirka'], ['uKrok', 'krok'], ['uRozkrok', 'rozkrok']]) { $(id).addEventListener('input', e => { zmenVstup({ [k]: cisloZ(e.target.value, { nula: k === 'rozkrok' }) }, true); clearTimeout(casovac); casovac = setTimeout(() => { zapisHistorii(); formUrcit(); }, 500); }); $(id).addEventListener('blur', formUrcit); }
  for (const [id, k] of [['uKrokTyp', 'krokTyp'], ['uKde', 'kde'], ['uDraha', 'draha'], ['uPodklad', 'podklad'], ['uStav', 'stav'], ['uObdobi', 'obdobi']]) $(id).addEventListener('change', e => zmenVstup({ [k]: e.target.value }));
  $('aHledat').addEventListener('input', seznam);
  document.addEventListener('change', e => { if (e.target.id === 'cPridat' && e.target.value && !S.porovnat.includes(e.target.value)) { S.porovnat.push(e.target.value); uloz(); porovnat(); } });
  for (const id of ['tCo', 'tDruh', 'tSkup', 'tList', 'tCislo', 'tTezke', 'tReseni']) $(id).addEventListener('change', tiskNahled);
  $('sDruh').addEventListener('change', e => { S.druh = e.target.value; S.draha = null; uloz(); skutecna(); if (S.pohled === 'atlas') KRESLI.atlas(); }); $('sPosuv').addEventListener('input', e => { S.mm = +e.target.value; uloz(); skutecna(); });
  function zAdresy() {
    let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; /* poškozený odkaz (#%) */ } const m = h.match(/^(druh|porovnat)=(.+)$/);
    if (m && m[1] === 'druh' && najdi(m[2])) { if (S.pohled === 'atlas' && S.druh === m[2]) return; S.druh = m[2]; S.detail = true; prepni('atlas'); } else if (m && m[1] === 'porovnat' && platne(m[2].split(','), 4).length) { S.porovnat = platne(m[2].split(','), 4); prepni('porovnat'); } else if ($('p-' + h) && S.pohled !== h) prepni(h);
  }
  window.STOPY = { S, $, $$, esc, uloz, stopa, vnitrek, ramec, n2, optDruhy, cisloZ, prepni, prekresli, stahni, zmenVstup, tr, PRIKAZY, jenZadni, KRESLI, najdi, kresbaDrahy };
  document.addEventListener('DOMContentLoaded', () => { prekresli(); prepni('urcit'); zAdresy(); addEventListener('hashchange', zAdresy); });
})();
