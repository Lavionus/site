/* ============================================================
   Mostní dílna – ovládání stránky: stavění myší, dotykem i klávesnicí,
   úkoly, dílna, zkouška, panely, ukládání a výstupy. Výuku kreslí
   vyuka_ui.js, okna výzev, porovnání a hledání okna_ui.js.
   ============================================================ */
(function () {
  'use strict';
  const M = MOSTY, U = MOSTY_ULOHY, Z = MOSTY_ZRICENI, V = MOSTY_VYSTUP, VY = MOSTY_VYZVY, $ = id => document.getElementById(id), esc = V.esc, cislo = V.cislo, kN = V.kN;
  const KLIC = 'webapp_mosty', KLIC_UKOLY = 'webapp_mosty_ukoly', KLIC_ULOZENE = 'webapp_mosty_ulozene', KLIC_VYZVY = 'webapp_mosty_vyzvy', KLIC_VLASTNI = 'webapp_mosty_vlastni';
  const cti = (k, v) => { try { const d = JSON.parse(localStorage.getItem(k)); return d == null ? v : d; } catch (e) { return v; } };
  let uloziste = true;                     // hláška o plném nebo zakázaném úložišti jen poprvé, ne po každé úpravě
  const zapis = (k, d) => { try { localStorage.setItem(k, JSON.stringify(d)); uloziste = true; return true; } catch (e) { if (uloziste) Dialog.chyba('Prohlížeč nedovolil uložit data (plné nebo vypnuté úložiště). Most si uložte do souboru.'); uloziste = false; return false; } };
  const klon = m => JSON.parse(JSON.stringify(m)), kc = x => `${cislo(x, 0)} Kč`, klid = matchMedia('(prefers-reduced-motion: reduce)');
  const pl = MOSTY_KRESBA.platno($('plocha'));

  const S = { rezim: 'dilna', uloha: null, most: null, dilna: null, nastroj: 'stavet', pid: 'a120', vybrPrut: -1, vybrUzel: -1, podil: 0.45, rychlost: 1, vliv: 0, stav: 'stavba', volby: { sily: true, pruhyb: false, cisla: false, mrizka: true, zvuk: true } };
  /* data z úložiště mohou být poškozená nebo cizí: co nesedí, se vynechá a nesmí shodit stránku */
  const jeObj = x => !!x && typeof x === 'object' && !Array.isArray(x), kladne = x => Number.isFinite(x) && x > 0;
  const cistyZaznam = z => { const r = {}; if (Array.isArray(z.u) && Array.isArray(z.p)) { r.u = z.u; r.p = z.p; } if (kladne(z.h)) r.h = Math.min(3, Math.round(z.h)) || 1; if (kladne(z.c)) r.c = z.c; if (z.v) r.v = 1; if (z.kdy) r.kdy = z.kdy; return r; };
  const ctiZaznamy = k => { const d = cti(k, {}), r = {}; if (jeObj(d)) for (const id of Object.keys(d)) if (jeObj(d[id])) r[id] = cistyZaznam(d[id]); return r; };
  const ctiVyzvy = () => { const d = ctiZaznamy(KLIC_VYZVY); for (const k of Object.keys(d)) if (!VY.platny(k)) delete d[k]; return d; };
  const ctiVlastni = () => { const d = cti(KLIC_VLASTNI, []); return Array.isArray(d) ? d.filter(z => jeObj(z) && jeObj(z.data) && z.id).map(z => Object.assign(cistyZaznam(z), { id: String(z.id), data: z.data }, z.moje ? { moje: 1 } : {})) : []; };
  const ctiUlozene = () => { const d = cti(KLIC_ULOZENE, []); return Array.isArray(d) ? d.filter(z => jeObj(z) && jeObj(z.m)).map((z, i) => ({ id: String(z.id || i), nazev: String(z.nazev || ''), kdy: kladne(z.kdy) ? z.kdy : 0, m: z.m })) : []; };
  let ukoly = ctiZaznamy(KLIC_UKOLY), ulozene = ctiUlozene(), vyzvy = ctiVyzvy(), vlastni = ctiVlastni(), zpetne = [], dopredne = [], vyp = {}, rekord = null;
  let uc = { typ: null }, okna = null;     // výuka a okna, doplní se na konci
  let kurzor = null, od = null, tah = null, cas = 0, spinavy = true, jizda = null, castice = [];

  /* ---------------- ukázka do dílny ---------------- */
  function ukazka() { const m = M.sablona(M.prazdny(24, { vozidlo: 'nakladak', hloubka: 7, krok: 2, ymax: 8 }), { typ: 'pratt', poli: 6, h: 4 }); const n = M.navrhni(m); n.most.nazev = I18N.t('Prattův nosník 24 m'); return n.most; }

  /* ---------------- záznamy úkolů: 18 pevných, výzva dne, vlastní ---------------- */
  const vlastniUkol = id => { const z = vlastni.find(x => x.id === id); try { return z ? VY.prevezmi(z.data) : null; } catch (e) { return null; } };
  function najdiUkol(id) { const d = /^den-(.*)$/.exec(id || ''); if (d) return VY.platny(d[1]) && d[1] <= VY.iso(new Date()) && d[1] >= '2026-01-01' ? VY.den(d[1]) : null; return U.podle(id) || vlastniUkol(id); }
  function zaznam(u, ciste) {              // zápis hráče k úkolu; ciste = jen přečíst, nezakládat
    if (u.druh === 'den') return vyzvy[u.datum] || (ciste ? {} : (vyzvy[u.datum] = {})); if (u.druh === 'vlastni') return vlastni.find(z => z.id === u.id) || {};
    return ukoly[u.id] || (ciste ? {} : (ukoly[u.id] = {}));
  }
  /** Můj zápis k úkolu a zápis z úložiště (mohlo ho mezitím změnit druhé okno): most můj, hvězdy a cena lepší z obou. */
  const spoj = (muj, jiny) => { const r = Object.assign({}, jiny, muj); if (jiny && (jiny.h || r.h)) r.h = Math.max(jiny.h || 0, muj.h || 0); if (jiny && jiny.c && muj.c) r.c = Math.min(jiny.c, muj.c); return r; };
  function ulozZaznam(u) {                 // ostatní úkoly nechá tak, jak jsou v úložišti právě teď
    const z = zaznam(u, true); if (!uloziste) { /* není odkud číst, platí paměť */ }
    else if (u.druh === 'vlastni') { const d = ctiVlastni(), i = d.findIndex(x => x.id === u.id); if (i >= 0) { d[i] = spoj(z, d[i]); vlastni = d; } }
    else if (u.druh === 'den') { const d = ctiVyzvy(); d[u.datum] = spoj(z, d[u.datum]); vyzvy = d; } else { const d = ctiZaznamy(KLIC_UKOLY); d[u.id] = spoj(z, d[u.id]); ukoly = d; }
    if (u.druh === 'vlastni') return zapis(KLIC_VLASTNI, vlastni); if (u.druh !== 'den') return zapis(KLIC_UKOLY, ukoly);
    const mez = VY.posun(VY.iso(new Date()), -21); for (const d of Object.keys(vyzvy)) if (d < mez && d !== u.datum) { delete vyzvy[d].u; delete vyzvy[d].p; if (!vyzvy[d].h) delete vyzvy[d]; } return zapis(KLIC_VYZVY, vyzvy);   // starým výzvám stačí hvězdy
  }
  const denText = d => I18N.datum(new Date(d + 'T12:00:00'), { day: 'numeric', month: 'numeric', year: 'numeric' }), bezI = u => u.druh === 'vlastni' ? ' data-i18n="ne"' : '';

  /* ---------------- stav, historie ---------------- */
  const povolene = () => S.rezim === 'ukoly' ? S.uloha.povolene : null;
  function uloz() {
    clearTimeout(ulozCas); ulozCas = 0;
    if (S.rezim === 'ukoly') { const z = zaznam(S.uloha); z.u = S.most.uzly; z.p = S.most.pruty; ulozZaznam(S.uloha); } else S.dilna = S.most;
    const d = cti(KLIC, null), cizi = d && d.most ? JSON.stringify(d.most) : '', muj = JSON.stringify(S.dilna);
    let most = S.dilna; const jine = !!dilnaZnama && !!cizi && cizi !== dilnaZnama && cizi !== muj;                  // dílnu mezitím změnilo druhé okno
    if (jine && muj === dilnaMoje) most = d.most; else { if (jine) odloz(d.most, 'Most z druhého okna', 'okno'); dilnaZnama = dilnaMoje = muj; }
    zapis(KLIC, { rezim: S.rezim, uloha: S.uloha && S.uloha.id, most, pid: S.pid, volby: S.volby, podil: S.podil, rychlost: S.rychlost });
  }
  let ulozCas = 0, dilnaZnama = '', dilnaMoje = '';        // most dílny, jak byl naposledy v úložišti, a jak ho v tu chvíli mělo tohle okno
  /** Odloží most mezi uložené, aby o něj uživatel nepřišel. id = jediné místo, které se přepisuje. */
  function odloz(data, nazev, id) {
    let m; try { m = M.over(klon(data)); } catch (e) { return false; } const otisk = U.otisk(m), d = ctiUlozene(); if (!m.pruty.length || otisk === U.otisk(ukazka())) return false;
    if (d.some(z => { try { return z.m.teren.L === m.teren.L && z.m.vozidlo === m.vozidlo && U.otisk(M.over(klon(z.m))) === otisk; } catch (e) { return false; } })) return false;
    const n = I18N.t(nazev); m.nazev = m.nazev || n; ulozene = d.filter(z => !id || z.id !== id); ulozene.unshift({ id: id || String(Date.now()), nazev: id ? n : m.nazev, kdy: Date.now(), m }); if (!zapis(KLIC_ULOZENE, ulozene)) return false;
    Dialog.info(id ? 'Dílnu mezitím změnilo druhé okno. Jeho most najdete v Most → Uložené mosty.' : 'Váš předchozí most najdete v Most → Uložené mosty.'); return true;
  }
  const ulozPozdeji = () => { clearTimeout(ulozCas); ulozCas = setTimeout(uloz, 300); };
  function zmen(fce) {                     // jedna vratná úprava
    if (S.stav !== 'stavba') zastav(); if (uc.typ) uc.zavri();
    const pred = JSON.stringify(S.most), v = fce(S.most); if (v === false || JSON.stringify(S.most) === pred) { spinavy = true; return false; }
    zpetne.push(pred); if (zpetne.length > 150) zpetne.shift(); dopredne = []; $('vysledek').hidden = true; vyber(-1, -1, true); prepocti(); ulozPozdeji(); return true;
  }
  function vrat(odkud, kam) { if (!odkud.length) return; if (S.stav !== 'stavba') zastav(); kam.push(JSON.stringify(S.most)); S.most = JSON.parse(odkud.pop()); if (S.rezim === 'dilna') S.dilna = S.most; vyber(-1, -1, true); naplnStaveniste(); prepocti(); ulozPozdeji(); }
  function nastavMost(m, o) { if (uc.typ) uc.zavri(); S.most = m; S.vliv = 0; if (S.rezim === 'dilna') S.dilna = m; if (!(o && o.historie)) { zpetne = []; dopredne = []; } S.vybrPrut = S.vybrUzel = -1; od = null; zastav(true); naplnStaveniste(); prepocti(); celek(); ulozPozdeji(); }

  /* ---------------- výpočet ---------------- */
  const rozsah = () => { const v = M.VOZIDLA[S.most.vozidlo]; return S.most.teren.L + (v ? v.rozvor : 0); };
  const polohaS = () => S.podil * rozsah(), vliv = () => { const v = M.stavy(S.most); if (!v[S.vliv]) S.vliv = 0; return v[S.vliv]; };
  const vlivText = v => [v.t ? `${v.t > 0 ? 'oteplení' : 'ochlazení'} o ${cislo(Math.abs(v.t), 0)} °C` : '', v.v ? (v.v > 0 ? 'vítr, závětrný nosník' : 'vítr, návětrný nosník') : ''].map(t => I18N.preloz(t)).filter(Boolean).join(' + ') || I18N.t('bez větru a teploty');
  function prepocti() {
    const m = S.most, tr = M.trasa(m); vyp = { trasa: tr, cena: M.cena(m), chyby: M.kontrola(m, povolene()) };
    vyp.chybne = new Set(vyp.chyby.filter(c => c.prut != null).map(c => c.prut));
    if (m.pruty.length) {
      vyp.res = M.resitel(m); vyp.st = M.statika(m, tr.ok ? polohaS() : null, vyp.res, vliv());
      if (vyp.st.ok && tr.ok && (S.rezim === 'dilna' || uc.typ || $('dList').open)) vyp.ob = M.obalka(m);
    }
    panely(); hud(); spinavy = true;
  }
  function jenPoloha() { if (vyp.res && vyp.trasa.ok && S.stav === 'stavba') { vyp.st = M.statika(S.most, polohaS(), vyp.res, vliv()); if (uc.typ) uc.vypis(); vypisVysledky(); if (S.vybrPrut >= 0 || S.vybrUzel >= 0) vypisVyber(); hud(); } textPolohy(); spinavy = true; }
  function textPolohy() { const s = polohaS(); $('poloha').value = Math.round(S.podil * 1000); $('polohaText').textContent = vyp.trasa && vyp.trasa.ok ? `první náprava ${cislo(s, 1)} m` : 'chybí mostovka'; $('poloha').disabled = !(vyp.trasa && vyp.trasa.ok) || S.stav !== 'stavba'; }

  function hud() {
    const h = [], m = S.most, st = vyp.st, b = (t, tr) => h.push(`<span${tr ? ` class="${tr}"` : ''}>${t}</span>`);
    if (S.rezim === 'ukoly') { const u = S.uloha, pres = vyp.cena.celkem > u.rozpocet; b(`${u.cislo ? `${u.cislo}. ` : u.druh === 'den' ? '📅 ' : '✉️ '}<b${bezI(u)}>${esc(u.nazev)}</b>`); b(`Cena <b>${kc(vyp.cena.celkem)}</b> z ${kc(u.rozpocet)}`, pres ? 'zle' : 'dobre'); }
    else { b(`Cena <b>${kc(vyp.cena.celkem)}</b>`); b(`Hmotnost <b>${cislo(vyp.cena.hmot / 1000, 1)} t</b>`); }
    if (S.stav === 'zriceni') b('Most se řítí', 'zle');
    else if (!m.pruty.length) b('Zatím není nic postavené');
    else if (st && !st.ok) b(st.lana ? 'Lana se povolila, most nemá oporu' : 'Konstrukce je pohyblivá – chybí pruty', 'zle');
    else if (vyp.trasa && !vyp.trasa.ok) b(esc(vyp.trasa.duvod), 'zle');
    else if (st) {
      if (S.rezim === 'dilna' && S.stav === 'stavba' && vyp.ob && vyp.ob.ok) { b(`Nejvyšší využití <b>${cislo(vyp.ob.vyuziti * 100, 0)} %</b>`, vyp.ob.vyuziti > 1 ? 'zle' : 'dobre'); b(`Průhyb <b>${cislo(vyp.ob.pruhyb * 1000, 1)} mm</b>`); }
      else { const v = Math.max(...st.vyuziti.map(q => q.v)); b(`Využití v této poloze <b>${v === Infinity ? '∞' : cislo(v * 100, 0)} %</b>`, v > 1 ? 'zle' : 'dobre'); }
      if (vyp.chyby.length) b(esc(vyp.chyby[0].text), 'zle');
    }
    const s = h.join(''); if ($('hud').innerHTML !== s) $('hud').innerHTML = s;
    $('tlZpet').disabled = !zpetne.length; $('tlZnovu').disabled = !dopredne.length;
  }

  /* ---------------- panely ---------------- */
  function panely() {
    $('tlUkoly').setAttribute('aria-pressed', S.rezim === 'ukoly'); $('tlDilna').setAttribute('aria-pressed', S.rezim === 'dilna');
    $('oUkol').hidden = S.rezim !== 'ukoly'; $('oStaveniste').hidden = S.rezim !== 'dilna'; $('tlNavrh').disabled = $('tlOptimal').disabled = S.rezim === 'ukoly'; document.body.classList.toggle('uci', !!uc.typ); $('oVyuka').hidden = !uc.typ; if (uc.typ) uc.vypis();
    document.querySelector('[data-nastroj=podpora]').hidden = S.rezim === 'ukoly'; if (S.rezim === 'ukoly' && S.nastroj === 'podpora') nastroj('stavet');
    if (S.rezim === 'ukoly') vypisUkol();
    vypisMaterial(); vypisVyber(); vypisVysledky(); textPolohy();
  }
  const hvezdy = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const vlivy = m => [m.vitr ? `vítr ${cislo(m.vitr, 0)} km/h` : '', m.tPlus ? `+${cislo(m.tPlus, 0)} °C` : '', m.tMinus ? `−${cislo(m.tMinus, 0)} °C` : ''].filter(Boolean).join(', ');
  function vypisUkol() {
    const u = S.uloha, v = M.VOZIDLA[u.st.vozidlo], c = vyp.cena.celkem, z = zaznam(u, true), el = $('oUkol'), vl = vlivy(S.most);
    el.innerHTML = `<h2><span${bezI(u)}>${esc(u.nazev)}</span> <span class="mensi">${u.cislo ? `Úkol ${u.cislo} z ${U.ULOHY.length}` : u.druh === 'den' ? `Výzva dne ${denText(u.datum)}` : 'Vlastní úkol'}</span></h2>${u.text ? `<p${bezI(u)}>${esc(u.text)}</p>` : ''}
      <dl class="udaje"><dt>Přejede</dt><dd>${esc(v.nazev)}, ${cislo(v.hmotnost, 1)} t</dd><dt>Rozpětí</dt><dd>${u.st.L} m</dd>${vl ? `<dt>Navíc</dt><dd>${esc(vl)}</dd>` : ''}<dt>Rozpočet</dt><dd>${kc(u.rozpocet)}</dd><dt>★★ do</dt><dd>${kc(u.dve)}</dd><dt>★★★ do</dt><dd>${kc(u.tri)}</dd>${u.pruhyb ? `<dt>Průhyb nejvýš</dt><dd>${cislo(u.st.L / u.pruhyb * 1000, 0)} mm (L/${u.pruhyb})</dd>` : ''}<dt>Dosaženo</dt><dd>${z.h ? hvezdy(z.h) : '–'}</dd>${!u.cislo && z.c ? `<dt>Nejlevnější most</dt><dd>${kc(z.c)}</dd>` : ''}</dl>
      <div class="ukazatel" role="img" aria-label="${`Utraceno ${cislo(c / u.rozpocet * 100, 0)} % rozpočtu`}"><i class="${c > u.rozpocet ? 'pres' : ''}" style="width:${Math.min(100, c / u.rozpocet * 100)}%"></i></div>
      <div class="rada">${u.cislo ? `<button class="tl" data-prikaz="predchozi" ${u.cislo === 1 ? 'disabled' : ''}>← Předchozí</button><button class="tl" data-prikaz="dalsi" ${u.cislo === U.ULOHY.length ? 'disabled' : ''}>Další →</button>` : u.druh === 'den' ? '<button class="tl" data-okno="vyzva">📅 Kalendář výzev</button>' : '<button class="tl" data-okno="vlastni">✉️ Vlastní úkoly</button>'}<button class="tl" data-prikaz="odZnova">Od začátku</button>${u.reseni ? '<button class="tl" data-prikaz="vzorReseni">Ukázat řešení</button>' : ''}</div><div id="rekordBox" style="margin-top:10px"></div>`;
    rekord = null; if (u.cislo) { rekord = Rekord.sleduj('webapp_hra_mosty_' + u.id, { vyssiLepsi: false, popisek: 'Nejlevnější most', format: kc }); rekord.prvek($('rekordBox')); }
  }
  const SKUPINY = [['deck', 'Mostovka'], ['drevo', 'Dřevo C24'], ['s235', 'Ocel S235'], ['s355', 'Ocel S355'], ['lano', 'Lano']];
  function vypisMaterial() {
    const pov = povolene(), je = id => !pov || pov.includes(id); if (!je(S.pid)) S.pid = pov.find(p => !M.PROFILY[p].deck) || pov[0];
    const p = M.PROFILY[S.pid], sk = p.deck ? 'deck' : p.mat, L = p.deck ? 4 : 3, u = M.unosnost(S.pid, L), m = M.MATERIALY[p.mat];
    $('oMaterial').innerHTML = `<h2>Z čeho stavět</h2><div class="mats" role="group" aria-label="Materiál">${SKUPINY.filter(([k]) => M.RADY[k].some(je)).map(([k, n]) => `<button class="volba" data-skupina="${k}" aria-pressed="${k === sk}">${n}</button>`).join('')}</div>
      <div class="mats" role="group" aria-label="Profil">${M.RADY[sk].filter(je).map(id => { const q = M.PROFILY[id]; return `<button class="volba" data-pid="${id}" aria-pressed="${id === S.pid}" title="${esc(q.nazev)}">${esc(q.zkr)}<small>${`${cislo(q.cena * 2, 0)} Kč/m`}</small></button>`; }).join('')}</div>
      <p style="margin:0"><b>${esc(p.nazev)}</b>${p.popis ? ` (${esc(p.popis)})` : ''}. ${p.lano ? `V tahu unese ${kN(u.tah, 0)} kN, tlak nepřenese.` : `V tahu unese ${kN(u.tah, 0)} kN, v tlaku při délce ${L} m ${kN(u.tlak, 0)} kN.`} ${p.deck ? `Mezi styčníky unese ohybový moment ${kN(u.ohyb, 0)} kNm.` : ''} ${`Nejdelší kus ${p.maxL} m.`}${m.druh === 'drevo' && !p.deck ? ' Kreslí se čárkovanou osou.' : ''}</p>`;
  }
  function vypisVyber() {
    const el = $('oVyber'), m = S.most, st = vyp.st; el.hidden = S.vybrPrut < 0 && S.vybrUzel < 0; if (el.hidden) { el.innerHTML = ''; return; }
    if (S.vybrPrut >= 0) {
      const i = S.vybrPrut, p = m.pruty[i], q = M.PROFILY[p[2]], l = M.delka(m, p), u = M.unosnost(p[2], l), N = st && st.ok ? st.N[i] : null, pov = povolene(), ob = vyp.ob && vyp.ob.ok ? vyp.ob : null;
      const rady = M.RADY[q.deck ? 'deck' : q.lano ? 'lano' : 'drevo'].concat(q.deck || q.lano ? [] : [...M.RADY.s235, ...M.RADY.s355, ...M.RADY.lano]).filter(id => !pov || pov.includes(id));
      let h = `<h2>${`Prut ${i + 1}`} <span class="mensi">${`styčníky ${p[0] + 1}–${p[1] + 1}`}</span></h2><div class="pole"><label class="siroke">Profil<select id="vyberProfil">${rady.map(id => `<option value="${id}"${id === p[2] ? ' selected' : ''}>${esc(M.PROFILY[id].nazev)}${['s235', 's355'].includes(M.PROFILY[id].mat) && !q.deck ? ' ' + M.PROFILY[id].mat.toUpperCase() : ''}</option>`).join('')}</select></label></div><dl class="udaje"><dt>Délka</dt><dd>${cislo(l, 2)} m</dd>`;
      if (N != null) h += `<dt>Síla teď</dt><dd class="${N > 50 ? 'tah' : N < -50 ? 'tlak' : ''}">${kN(N)} kN ${N > 50 ? 'tah' : N < -50 ? 'tlak' : ''}</dd>`;
      h += `<dt>Unese v tahu</dt><dd>${kN(u.tah, 0)} kN</dd>`; if (!q.lano) h += `<dt>Unese v tlaku</dt><dd>${kN(u.tlak, 0)} kN</dd><dt>Štíhlost, součinitel vzpěru</dt><dd>${cislo(u.lambda, 0)}; ${cislo(u.chi, 2)}</dd>`;
      if (ob) { const o = ob.pruty[i], sv = o.stav && (o.stav.t || o.stav.v) ? `, ${vlivText(o.stav)}` : ''; h += `<dt>Za celý přejezd</dt><dd>${`${kN(o.Nmin)} až ${kN(o.Nmax)} kN`}</dd><dt>Využití</dt><dd>${`${cislo(o.v * 100, 0)} %`} (${esc(o.duvod)}${esc(sv)})</dd>`; }
      h += '</dl>'; if (ob && ob.vliv) h += cara(M.pricinkova(ob, m, i));
      el.innerHTML = h + '<div class="rada"><button class="tl" data-prikaz="smazVyber">🗑 Smazat prut</button></div>';
      $('vyberProfil').onchange = e => { const id = e.target.value; zmen(x => { x.pruty[i][2] = id; }); vyber(i, -1); };
    } else {
      const i = S.vybrUzel, k = M.kotvaV(m, ...m.uzly[i]); let h = `<h2>${`Styčník ${i + 1}`} <span class="mensi">${`x = ${cislo(m.uzly[i][0], 1)} m, y = ${cislo(m.uzly[i][1], 1)} m`}</span></h2>`;
      if (st && st.ok) {
        const s = M.stycnik(m, st, i), r = (a, b, c, d) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${d}</td></tr>`;
        h += `<p>Styčníková metoda: síly všech prutů, zatížení a podpory se ve styčníku musí vyrušit.</p><table><thead><tr><th>kN</th><th>Síla</th><th>Vodorovně</th><th>Svisle</th></tr></thead><tbody>${s.cleny.map(c => r(`Prut ${c.prut + 1}`, `<span class="${c.N > 50 ? 'tah' : c.N < -50 ? 'tlak' : ''}">${kN(c.N)}</span>`, kN(c.N * c.c), kN(c.N * c.s))).join('')}${r('Zatížení', '', kN(s.F[0]), kN(s.F[1]))}${s.reakce ? r('Podpora', '', kN(s.reakce.x), kN(s.reakce.y)) : ''}<tr><th>Součet</th><td></td><th>${kN(s.soucet[0])}</th><th>${kN(s.soucet[1])}</th></tr></tbody></table>`;
        h += `<dl class="udaje" style="margin-top:8px"><dt>Posun</dt><dd>${`${cislo(st.u[2 * i] * 1000, 1)} mm vodorovně, ${cislo(st.u[2 * i + 1] * 1000, 1)} mm svisle`}</dd></dl>`;
      }
      if (k && ob0() && k[2] === 'k') { const r = vyp.ob.reakce.find(q => q.uzel === i); if (r && r.uMax - r.uMin > 5e-5) h += `<dl class="udaje"><dt>Ložisko se posune</dt><dd>${`${cislo(r.uMin * 1000, 1)} až ${cislo(r.uMax * 1000, 1)} mm`}</dd></dl>`; }
      if (k) h += `<p>${k[2] === 'p' ? 'Pevná podpora drží styčník vodorovně i svisle.' : 'Posuvná podpora drží jen svisle, vodorovně se může hýbat.'}</p>`;
      el.innerHTML = h + '<div class="rada"><button class="tl" data-prikaz="smazVyber">🗑 Smazat styčník i pruty</button></div>';
    }
  }
  const ob0 = () => S.rezim === 'dilna' && vyp.ob && vyp.ob.ok ? vyp.ob : null;
  function cara(b) {                       // příčinková čára
    const w = 300, h = 96, x0 = b[0][0], x1 = b[b.length - 1][0], ma = Math.max(0.05, ...b.map(q => q[1])), mi = Math.min(-0.05, ...b.map(q => q[1])), X = x => 8 + (x - x0) / (x1 - x0) * (w - 16), Y = v => 20 + (ma - v) / (ma - mi) * (h - 40), nej = b.reduce((a, q) => Math.abs(q[1]) > Math.abs(a[1]) ? q : a);
    const d = b.map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join('');
    return `<svg class="cara" viewBox="0 0 ${w} ${h}" role="img" aria-label="Příčinková čára prutu"><path d="${d}L${X(x1)} ${Y(0)}L${X(x0)} ${Y(0)}Z" fill="var(--accent-soft)"/><line x1="8" x2="${w - 8}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--text-faint)"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2"/><circle cx="${X(nej[0])}" cy="${Y(nej[1])}" r="3.5" fill="var(--accent)"/><text x="${Math.min(w - 40, Math.max(30, X(nej[0])))}" y="${nej[1] > 0 ? Y(nej[1]) - 6 : Y(nej[1]) + 13}" text-anchor="middle" font-size="11" fill="var(--text)">${cislo(nej[1], 2)}</text></svg><p style="font-size:.76rem;margin:4px 0 8px">Příčinková čára: jakou část tíhy prut dostane, když břemeno stojí právě tam. Nahoře tah, dole tlak.</p>`;
  }
  function vypisVysledky() {
    const el = $('oVysledky'), m = S.most, st = vyp.st, ob = S.rezim === 'dilna' && vyp.ob && vyp.ob.ok ? vyp.ob : null; let h = '<h2>Pruty a síly</h2>';
    if (!m.pruty.length) { el.innerHTML = h + '<p>Vyberte profil a táhněte na staveništi od bodu k bodu.</p>'; return; }
    const ur = M.urcitost(m);
    h += '<div class="legenda"><span><i style="background:var(--tah)"></i>tah</span><span><i style="background:var(--tlak)"></i>tlak</span><span><i style="background:var(--nula)"></i>bez síly</span></div>';
    if (st && !st.ok) h += `<p>${st.lana ? 'V této poloze by se povolila lana a most by ztratil oporu.' : ur.stupen < 0 ? `Chybí nejméně tolik prutů nebo vazeb: ${-ur.stupen}. Přerušovaná čára ukazuje, kudy se most pohne.` : 'Prutů je dost, ale jsou na špatném místě. Přerušovaná čára ukazuje, kudy se most pohne.'}</p>`;
    if (S.rezim === 'dilna') h += `<dl class="udaje"><dt>Pruty + vazby − 2 × styčníky</dt><dd>${`${ur.pruty} + ${ur.vazby} − ${2 * ur.stycniky} = ${ur.stupen}`}</dd><dt>Soustava</dt><dd>${st && !st.ok || ur.stupen < 0 ? 'pohyblivá' : ur.stupen ? 'staticky neurčitá' : 'staticky určitá'}</dd></dl>`;
    if (st && st.ok) {
      const v = i => ob ? ob.pruty[i].v : st.vyuziti[i].v, por = m.pruty.map((p, i) => i).sort((a, b) => v(b) - v(a));
      h += `<table id="tabPruty"><thead><tr><th>Prut</th><th>Délka</th><th>${ob ? 'Síla teď' : 'Síla'}</th><th>${ob ? 'Využití za přejezd' : 'Využití'}</th></tr></thead><tbody>${por.map(i => `<tr data-prut="${i}" class="${v(i) > 1 ? 'nad' : ''}${i === S.vybrPrut ? ' vybrany' : ''}"><td><button aria-label="${`Vybrat prut ${i + 1}`}">${i + 1}</button></td><td>${cislo(M.delka(m, m.pruty[i]), 1)} m</td><td class="${st.N[i] > 50 ? 'tah' : st.N[i] < -50 ? 'tlak' : ''}">${kN(st.N[i])}</td><td>${v(i) === Infinity ? '∞' : cislo(v(i) * 100, 0)} %</td></tr>`).join('')}</tbody></table>`;
    }
    el.innerHTML = h;
  }
  function vyber(p, u, ticho) { S.vybrPrut = p; S.vybrUzel = u; if (!ticho) { vypisVyber(); vypisVysledky(); } spinavy = true; }
  function naplnStaveniste() {
    const m = S.most, t = m.teren; $('sNazev').value = m.nazev; $('sL').value = t.L; $('sY1').value = t.y1; $('sH').value = t.hloubka; $('sKrok').value = String(m.krok); $('sVozidlo').value = m.vozidlo; $('sDyn').value = m.dyn; $('sSouc').value = m.gQ > 1.2 ? '1.35' : '1';
    $('sVitr').value = m.vitr || 0; $('sPlus').value = m.tPlus || 0; $('sMinus').value = m.tMinus || 0; $('sSirka').value = m.sirka || 4; $('sKrajina').value = String(m.krajina || 0); const st = M.stavy(m); if (!st[S.vliv]) S.vliv = 0;
    $('sStav').innerHTML = st.map((v, i) => `<option value="${i}"${i === S.vliv ? ' selected' : ''}>${esc(vlivText(v))}</option>`).join(''); $('sStav').disabled = st.length < 2; const vl = vlivy(m); $('vlivySouhrn').innerHTML = vl ? `<b>${esc(vl)}</b>` : '';
  }
  function zmenStaveniste(pole) {
    const cisloZ = (id, a, b, v) => { const n = I18N.precti ? I18N.precti($(id).value) : parseFloat($(id).value); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : v; };
    zmen(m => {
      const t = m.teren, L0 = t.L, y0 = t.y1 || 0;
      const cele = (id, a, b, v) => Math.round(cisloZ(id, a, b, v)); let L = L0, y1 = y0, h = t.hloubka;
      ({                                   // jen změněné pole: ostatní hodnoty mohou být z cizího souboru jemnější, než pole umí
        sNazev: () => { m.nazev = $('sNazev').value.trim(); }, sKrok: () => { m.krok = +$('sKrok').value; }, sVozidlo: () => { m.vozidlo = $('sVozidlo').value; }, sDyn: () => { m.dyn = cisloZ('sDyn', 1, 2, m.dyn); }, sSouc: () => { m.gG = m.gQ = +$('sSouc').value; },
        sVitr: () => { m.vitr = cele('sVitr', 0, 200, m.vitr || 0); }, sPlus: () => { m.tPlus = cele('sPlus', 0, 60, m.tPlus || 0); }, sMinus: () => { m.tMinus = cele('sMinus', 0, 60, m.tMinus || 0); }, sSirka: () => { m.sirka = cisloZ('sSirka', 2, 12, m.sirka || 4); }, sKrajina: () => { m.krajina = +$('sKrajina').value || 0; },
        sL: () => { L = cele('sL', 4, 80, L0); }, sY1: () => { y1 = cele('sY1', -6, 6, y0); }, sH: () => { h = cele('sH', 3, 30, t.hloubka); },
      })[pole]();
      if (L !== L0 || y1 !== y0) {         // pravý břeh se hne i s podporami a uzly, které na něm stojí
        const posun = b => { if (b[0] >= L0 - 1e-6) { b[0] += L - L0; b[1] += y1 - y0; } return b; };
        m.kotvy.forEach(posun); m.uzly.forEach(posun); t.pilire = (t.pilire || []).filter(p => p[0] < L - 0.5); m.kotvy = m.kotvy.filter(k => k[0] <= 1e-6 || k[0] >= L - 1e-6 || t.pilire.some(p => p[0] === k[0])); t.xmax += L - L0; t.L = L; t.y1 = y1; M.sjednot(m); t.ymax = Math.max(8, Math.round(L / 3), y1 + 4, Math.ceil(m.uzly.reduce((a, u) => Math.max(a, u[1]), 0)));
      }
      if (h !== t.hloubka) { t.hloubka = h; t.voda = Math.max(0.5, h - 1.5); t.ymin = -h + 1; }
    });
    if (['sL', 'sY1', 'sH'].includes(pole)) celek(); naplnStaveniste();
  }

  /* ---------------- režimy a úkoly ---------------- */
  function otevriUkol(u, zamerne) {
    if (S.rezim === 'dilna') S.dilna = S.most; S.rezim = 'ukoly'; S.uloha = u; const z = zaznam(u, true), m = U.zaklad(u);
    if (z && Array.isArray(z.u) && Array.isArray(z.p) && z.p.length && !zamerne) { try { const o = M.over(Object.assign(klon(m), { uzly: z.u, pruty: z.p })); m.uzly = o.uzly; m.pruty = o.pruty; nastavMost(m); return; } catch (e) { /* poškozený zápis → od začátku */ } }
    nastavMost(U.zacatek(u));
  }
  function doDilny(m) {                    // nový most (vzor, soubor, uložený, odkaz) nahradí ten v dílně; ↶ ho vrátí
    if (S.stav !== 'stavba') zastav(true); const bylaDilna = S.rezim === 'dilna', pred = m && S.dilna && S.dilna.pruty.length ? JSON.stringify(S.dilna) : ''; if (!bylaDilna) uloz(); S.rezim = 'dilna'; S.uloha = null;
    nastavMost(m || S.dilna || ukazka(), { historie: bylaDilna }); if (!bylaDilna) zpetne = []; dopredne = []; if (pred && pred !== JSON.stringify(S.most)) zpetne.push(pred); hud();
  }
  function vypisKarty() {
    $('karty').innerHTML = U.ULOHY.map(u => { const z = ukoly[u.id] || {}, v = M.VOZIDLA[u.st.vozidlo]; return `<button class="karta" data-uloha="${u.id}"><b>${u.cislo}. ${esc(u.nazev)}</b><span class="hv" aria-label="${`Hvězdy: ${z.h || 0} ze 3`}">${hvezdy(z.h || 0)}</span><span class="maly">${`${u.st.L} m · ${I18N.preloz(v.nazev)} ${cislo(v.hmotnost, 1)} t`}</span><span class="maly">${`rozpočet ${kc(u.rozpocet)}`}${z.c ? ` · ${`nejlépe ${kc(z.c)}`}` : ''}</span></button>`; }).join('');
  }

  /* ---------------- zkouška ---------------- */
  function duvodTextem(z) {
    const p = z.prvni; if (!p || p.prut < 0) return 'Lana se pod vozidlem povolila a most ztratil oporu.';
    const m = S.most, st = M.statika(m, p.s, null, p.stav), l = M.delka(m, m.pruty[p.prut]), u = M.unosnost(m.pruty[p.prut][2], l), N = Math.abs(st.N[p.prut]), n = p.prut + 1;
    return duvodPrutu(p, m, u, l, N, n, st) + (p.stav && (p.stav.t || p.stav.v) ? ` Rozhodlo přitom: ${vlivText(p.stav)}.` : '');
  }
  function duvodPrutu(p, m, u, l, N, n, st) {
    const [a, b] = m.pruty[p.prut]; if (M.PROFILY[m.pruty[p.prut][2]].deck) {
      const ohyb = cislo(st.M[p.prut] / u.ohyb * 100, 0); if (st.N[p.prut] >= 0) return `Mostovka mezi styčníky ${a + 1} a ${b + 1} se zlomila. Ohyb pod koly vyčerpal ${ohyb} % její únosnosti, tah dalších ${cislo(N / u.tah * 100, 0)} %. Zkraťte pole, nebo dejte silnější mostovku.`;
      return `Mostovka mezi styčníky ${a + 1} a ${b + 1} se zlomila. Ohyb pod koly vyčerpal ${ohyb} % její únosnosti, tlak dalších ${cislo(N / u.tlak * 100, 0)} %. Zkraťte pole, nebo dejte silnější mostovku.`;
    }
    if (p.duvod === 'tah') return `Prut ${n} se přetrhl: táhne ho ${kN(N, 0)} kN, unese ${kN(u.tah, 0)} kN. Pomůže větší profil nebo vyšší nosník.`;
    if (p.duvod === 'vzpěr') return `Prut ${n} se vybočil: tlačí na něj ${kN(N, 0)} kN, ale při délce ${cislo(l, 1)} m unese jen ${kN(u.tlak, 0)} kN. Zkraťte ho, nebo mu dejte širší profil.`;
    return `Prut ${n} se rozdrtil: tlačí na něj ${kN(N, 0)} kN, unese ${kN(u.tlak, 0)} kN.`;
  }
  function vyzkousej() {
    if (S.stav !== 'stavba') { zastav(); return; } if (uc.typ) uc.zavri();
    od = null; const m = S.most, z = M.zkouska(m, S.uloha && S.rezim === 'ukoly' ? S.uloha : null);
    if (z.druh === 'stavba') { const c = z.chyby[0]; if (c.prut != null) { nastroj('vybrat'); vyber(c.prut, -1); } Dialog.chyba(c.text); return; }
    $('vysledek').hidden = true; vyber(-1, -1); S.stav = 'jizda'; const v = M.VOZIDLA[m.vozidlo], start = -v.predek - 0.5;
    jizda = { z, s: start, konec: m.teren.L + v.rozvor + 2, padS: z.druh === 'zriceni' || z.druh === 'mechanismus' ? ((z.prvni || z).s ?? -1e9) : null, res: vyp.res, stav: z.prvni && z.prvni.stav || vliv() };
    $('tlZkouska').textContent = '■ Zastavit'; if (jizda.padS != null && jizda.padS < start) zrit(); hud(); textPolohy(); spinavy = true;
  }
  function zrit() {
    const z = jizda.z, m = S.most, s = jizda.padS < -100 ? null : jizda.padS, st = z.druh === 'zriceni' ? M.statika(m, s, null, jizda.stav) : null, o = { s, u: st && st.ok ? st.u : null, praskle: [], trasa: vyp.trasa };
    if (z.druh === 'mechanismus' || !z.prvni || z.prvni.prut < 0) o.rozhybat = z.obalka && z.obalka.mechanismus; else o.praskle = [{ prut: z.prvni.prut, duvod: z.prvni.duvod === 'tah' ? 'tah' : 'vzpěr' }];
    jizda.zr = Z.start(m, o); jizda.udalost = 0; jizda.t = 0; S.stav = 'zriceni'; hud();
  }
  function zastav(ticho) { jizda = null; castice = []; S.stav = 'stavba'; $('vysledek').hidden = true; $('tlZkouska').textContent = '▶ Vyzkoušet'; if (!ticho) { hud(); textPolohy(); } spinavy = true; }
  function konecZkousky() {
    const z = jizda.z, u = S.rezim === 'ukoly' ? S.uloha : null, el = $('vysledek'); S.stav = 'konec'; let h = '', dalsi = '';
    if (z.ok) {
      zvuk('ok');
      if (u) {
        const n = U.hvezdy(u, z.cena.celkem), r = u.reseni ? u.reseni() : null, stejne = !!r && !!zaznam(u, true).v && U.otisk(r) === U.otisk(S.most);
        h = `<h2>${esc(M.VOZIDLA[S.most.vozidlo].nazev)}: přejezd v pořádku</h2><div class="hv" aria-label="${`Hvězdy: ${n} ze 3`}">${hvezdy(n)}</div>`;
        if (stejne) h += '<p>Tohle je vzorové řešení, do rekordů se nepočítá. Zkuste postavit vlastní, třeba bude levnější.</p>';
        else { const zz = zaznam(u), novy = rekord ? rekord.zapis(z.cena.celkem) : z.cena.celkem < (zz.c || Infinity); if (!zz.h && u.druh === 'den') zz.kdy = VY.iso(new Date()); zz.h = Math.max(zz.h || 0, n); zz.c = Math.min(zz.c || Infinity, z.cena.celkem); uloz(); vypisUkol(); h += `<p>${`Most stojí ${kc(z.cena.celkem)}.`} ${novy ? 'Je to váš nejlevnější!' : ''} ${n < 3 ? `Na ${'★'.repeat(n + 1)} je potřeba ${kc(n === 2 ? u.tri : u.dve)}. Ubírejte tam, kde mají pruty malé využití.` : u.druh === 'vlastni' ? z.cena.celkem < u.vzor ? `Je levnější než most autora úkolu (${kc(u.vzor)}).` : 'Stejně levně jako autor úkolu.' : 'Levněji už to skoro nejde.'}</p>`; if (u.druh === 'den') { const se = VY.serie(vyzvy, VY.iso(new Date())); if (se > 1) h += `<p>${`Výzvy v řadě: ${se}.`}</p>`; } if (n === 3) konfety(); }
        if (u.druh === 'den' && !stejne) dalsi = '<button class="tl hlavni-tl" data-prikaz="sdilet">🔗 Zkopírovat výsledek</button>';
        if (u.cislo < U.ULOHY.length) dalsi = '<button class="tl hlavni-tl" data-prikaz="dalsi">Další úkol →</button>';
      } else h = `<h2>Most vydržel</h2><p>${`Nejvyšší využití ${cislo(z.obalka.vyuziti * 100, 0)} % má prut ${z.obalka.nejPrut + 1}, největší průhyb od vozidla je ${cislo(z.obalka.pruhyb * 1000, 1)} mm.`}</p>`;
    } else if (z.druh === 'rozpocet') h = `<h2>Vydržel, ale je drahý</h2><p>${`Most stojí ${kc(z.cena.celkem)}, rozpočet je ${kc(u.rozpocet)}. Zmenšete profily prutů s malým využitím, nebo uberte styčníky.`}</p>`;
    else if (z.druh === 'pruhyb') h = `<h2>Vydržel, ale moc se prohnul</h2><p>${`Průhyb ${cislo(z.obalka.pruhyb * 1000, 0)} mm, povoleno je ${cislo(z.mez * 1000, 0)} mm. Nejvíc pomůže vyšší nosník a silnější krajní pásy.`}</p>`;
    else if (z.druh === 'mechanismus') h = `<h2>Most se složil</h2><p>${esc(z.duvod)} Hledejte čtyřúhelníky bez úhlopříčky a styčníky, které nic nedrží.</p>`;
    else h = `<h2>Most se zřítil</h2><p>${esc(duvodTextem(z))}</p>`;
    el.innerHTML = h + `<div class="rada">${dalsi}<button class="tl${dalsi ? '' : ' hlavni-tl'}" data-prikaz="keStavbe">Zpět ke stavbě</button>${z.prvni && z.prvni.prut >= 0 ? '<button class="tl" data-prikaz="ukazVinika">Ukázat ten prut</button>' : ''}<button class="tl" data-prikaz="znovuZkouska">↻ Pustit znovu</button></div>`; el.hidden = false; hud();
  }

  const KONFETY = ['#e5484d', '#f5a524', '#30a46c', '#3b82f6', '#a855f7', '#f472b6'];
  function konfety() { if (klid.matches) return; const m = S.most, v = Math.max(3, m.teren.L * 0.3); for (let i = 0; i < 90; i++) castice.push({ x: m.teren.L * (0.2 + Math.random() * 0.6), y: v + Math.random() * 2, vx: (Math.random() - 0.5) * 7, vy: 3 + Math.random() * 6, r: 3 + Math.random() * 3, z: 1.6 + Math.random(), barva: KONFETY[i % 6], hran: true }); }

  /* ---------------- zvuky ---------------- */
  let ac = null;
  function zvuk(typ, sila) {
    if (!S.volby.zvuk) return; try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
      if (typ === 'ok') { [523, 659, 784].forEach((f, i) => { const o = ac.createOscillator(), k = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; k.gain.setValueAtTime(0, t + i * 0.11); k.gain.linearRampToValueAtTime(0.09, t + i * 0.11 + 0.02); k.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.5); o.connect(k); k.connect(g); o.start(t + i * 0.11); o.stop(t + i * 0.11 + 0.55); }); return; }
      const d = typ === 'voda' ? 0.7 : 0.25, b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, typ === 'voda' ? 2 : 6);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = b; f.type = typ === 'voda' ? 'lowpass' : 'bandpass'; f.frequency.value = typ === 'voda' ? 700 : typ === 'zlomeni' ? 900 : 2400; f.Q.value = typ === 'voda' ? 0.5 : 3; g.gain.value = Math.min(0.35, 0.12 * (sila || 1.5)); s.connect(f); f.connect(g); s.start();
    } catch (e) { /* bez zvuku */ }
  }

  /* ---------------- smyčka ---------------- */
  let posledni = 0, blik = 0;
  function tik(ted) {
    requestAnimationFrame(tik); const dt = Math.min(0.05, (ted - posledni) / 1000 || 0); if ((S.stav === 'jizda' || S.stav === 'zriceni') && !document.hidden) pl.mereni(ted - posledni); posledni = ted;
    if (S.stav === 'jizda') {
      cas += dt; const v = M.VOZIDLA[S.most.vozidlo]; jizda.s += dt * v.v * S.rychlost; let konec = false;
      if (jizda.padS != null && jizda.s >= jizda.padS) { jizda.s = jizda.padS; vyp.st = M.statika(S.most, jizda.s, jizda.res, jizda.stav); zrit(); }
      else { if (jizda.s >= jizda.konec) { jizda.s = jizda.konec; konec = true; } vyp.st = M.statika(S.most, Math.max(-0.001, jizda.s), jizda.res, jizda.stav); if (konec) konecZkousky(); else hud(); }
      spinavy = true;
    } else if (S.stav === 'zriceni' || (S.stav === 'konec' && jizda && jizda.zr && jizda.t < 14)) {
      cas += dt; const k = dt * (jizda.t < 0.7 ? 0.35 : 1); jizda.zr.krok(k); jizda.t += dt;
      while (jizda.udalost < jizda.zr.udalosti.length) { const e = jizda.zr.udalosti[jizda.udalost++]; zvuk(e.typ, e.sila); const n = e.typ === 'voda' ? Math.round(6 + 7 * e.sila) : 7; for (let i = 0; i < n && castice.length < 260; i++) castice.push({ x: e.x + (Math.random() - 0.5) * 0.8, y: e.y, vx: (Math.random() - 0.5) * 5, vy: e.typ === 'voda' ? 2 + Math.random() * 5 * Math.sqrt(e.sila + 0.2) : (Math.random() - 0.3) * 4, r: 1.5 + Math.random() * 2.5, z: 1, b: e.typ === 'voda' ? 'voda' : 'warn' }); }
      if (S.stav === 'zriceni' && (jizda.t > 5.5 || (jizda.t > 2 && jizda.zr.rychlost < 0.3))) konecZkousky(); spinavy = true;
    }
    if (castice.length) { for (const c of castice) { c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z -= dt * 0.9; } castice = castice.filter(c => c.z > 0); spinavy = true; }
    const zivy = S.stav === 'stavba' && !klid.matches && vyp.st && (!vyp.st.ok || vyp.st.vyuziti.some(q => q.v > 1)) || S.stav === 'stavba' && !klid.matches && vyp.chybne && vyp.chybne.size;
    if (document.hidden) return;
    if (zivy) { cas += dt; if (ted - blik > 55) { blik = ted; spinavy = true; } }      // blikání vady stačí 18× za sekundu, ať stojící stránka nezatěžuje stroj
    if (uc.typ === 'kmit' && !klid.matches) { cas += dt; spinavy = true; }
    if (spinavy) { spinavy = false; kresli(); }
  }
  function kresli() {
    const st = vyp.st, m = S.most, jede = S.stav === 'jizda' || (S.stav === 'konec' && jizda && !jizda.zr); let zv = 0;
    if (st && st.ok && S.volby.pruhyb) { let max = 0; const u = st.u; for (let i = 0; i < u.length; i++) max = Math.max(max, Math.abs(u[i])); zv = max > 1e-9 ? Math.min(400, Math.max(1, m.teren.L * 0.035 / max)) : 0; if (jede || S.stav === 'zriceni') zv = Math.min(zv, 60); }
    const vy = uc.typ ? uc.kresba() : null, posunuti = uc.typ === 'kmit' ? uc.posunuti(cas) : null; if (vy) zv = 0;
    pl.kresli({ most: m, vyuka: vy, posunuti, cisloEta: e => cislo(e, 2), pohyb: jede && S.stav !== 'konec' || S.stav === 'zriceni' || castice.length > 0 || uc.typ === 'kmit', st: st && st.ok ? st : null, poloha: jede ? jizda.s : S.stav === 'stavba' && vyp.trasa.ok && st && st.ok ? polohaS() : S.stav === 'stavba' ? -M.VOZIDLA[m.vozidlo].predek - 0.5 : null, volby: uc.typ === 'kmit' ? Object.assign({}, S.volby, { sily: false }) : S.stav === 'stavba' ? S.volby : Object.assign({}, S.volby, { sily: S.volby.sily && S.rychlost < 2, cisla: false }), zvetseni: zv, vybrPrut: S.vybrPrut, vybrUzel: S.vybrUzel, nahled: nahled(), kurzor: S.stav === 'stavba' && !od && !uc.typ ? kurzor : null, mechanismus: st && !st.ok ? st.mechanismus : null, zriceni: jizda && jizda.zr, castice, cas, stavba: S.stav === 'stavba', chybne: vyp.chybne, cisloSily: N => kN(N, Math.abs(N) < 9950 ? 1 : 0) });
  }
  const celek = () => { pl.celek(S.most, 48); spinavy = true; };

  /* ---------------- stavění ---------------- */
  function chyt(x, y) {                    // nejbližší bod mřížky, uzel nebo podpora, kam jde stavět
    const m = S.most, k = m.krok, kand = [[Math.round(x / k) * k, Math.round(y / k) * k], ...m.uzly, ...m.kotvy.map(q => [q[0], q[1]])]; let nej = null, d = Infinity;
    for (const b of kand) { const e = Math.hypot(b[0] - x, b[1] - y); if (e < d - 1e-9 && !M.vTerenu(m, b[0], b[1]) && M.vRozsahu(m, b[0], b[1])) { d = e; nej = b; } }
    return nej && d <= Math.max(k * 0.75, 16 / pl.z) ? [nej[0] + 0, nej[1] + 0] : null;
  }
  const dlouhy = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > M.PROFILY[S.pid].maxL + 1e-6;
  const jeDeck = () => !!M.PROFILY[S.pid].deck;
  function lze(a, b) { if (jeDeck()) return deliDeck(a, b) != null; return !dlouhy(a, b) && !(S.most.prekazky || []).some(o => M.protina(a, b, o)); }
  const deliDeck = (a, b) => M.deleni(a, b, S.most.krok, M.PROFILY[S.pid].maxL);      // mostovka jedním tahem: pole nejvýš 4 m po mřížce
  function nahled() { if (!od || S.stav !== 'stavba') return null; const b = kurzor || od, l = Math.hypot(b[0] - od[0], b[1] - od[1]), ok = l > 0 && lze(od, b); return { a: od, b, ok, text: ok || l === 0 ? `${cislo(l, 1)} m` : jeDeck() ? 'Moc strmé' : dlouhy(od, b) ? `${cislo(l, 1)} m, nejvýš ${M.PROFILY[S.pid].maxL} m` : 'Tudy to nejde' }; }
  function postav(a, b) {
    if (!lze(a, b)) { const p = M.PROFILY[S.pid]; Dialog.chyba(jeDeck() ? 'Mostovka smí stoupat nejvýš jeden metr na čtyři metry délky.' : dlouhy(a, b) ? `Nejdelší kus tohoto materiálu má ${p.maxL} m. Rozdělte prut styčníkem.` : 'Tudy prut vést nejde, zasahuje do volného prostoru.'); return false; }
    const q = jeDeck() ? deliDeck(a, b) : [a, b]; return zmen(m => { for (let i = 1; i < q.length; i++) M.pridejPrut(m, ...q[i - 1], ...q[i], S.pid); });
  }
  function podBodem(px, py, r) {           // {uzel} nebo {prut} pod ukazatelem
    const m = S.most, b = m.uzly.map(u => pl.naPlatno(u[0], u[1])); let nej = r || 14, u = -1; b.forEach((q, i) => { const d = Math.hypot(q[0] - px, q[1] - py); if (d < nej) { nej = d; u = i; } });
    let nd = r || 12, p = -1; m.pruty.forEach((q, i) => { const A = b[q[0]], B = b[q[1]], dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(A[0] + dx * t - px, A[1] + dy * t - py); if (d < nd) { nd = d; p = i; } });
    return { uzel: u, prut: p };
  }
  function nastroj(n) { S.nastroj = n; od = null; document.querySelectorAll('[data-nastroj]').forEach(b => b.setAttribute('aria-pressed', b.dataset.nastroj === n)); $('plocha').style.cursor = n === 'stavet' ? 'crosshair' : n === 'mazat' ? 'not-allowed' : 'default'; spinavy = true; }
  function prepniPodporu(b) {
    zmen(m => { const t = m.teren, i = m.kotvy.findIndex(k => Math.abs(k[0] - b[0]) < 1e-6 && Math.abs(k[1] - b[1]) < 1e-6); t.pilire = t.pilire || [];
      if (i < 0) { m.kotvy.push([b[0], b[1], 'p']); if (b[0] > 0.3 && b[0] < t.L - 0.3) { t.pilire = t.pilire.filter(p => Math.abs(p[0] - b[0]) > 0.4); m.kotvy = m.kotvy.filter((k, j) => j === m.kotvy.length - 1 || Math.abs(k[0] - b[0]) > 0.4); t.pilire.push([b[0], b[1]]); } }
      else if (m.kotvy[i][2] === 'p') m.kotvy[i][2] = 'k'; else { m.kotvy.splice(i, 1); t.pilire = t.pilire.filter(p => Math.abs(p[0] - b[0]) > 1e-6); } });
  }

  const cv = $('plocha'), prsty = new Map(); let stipnuti = null;
  const misto = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } const p = misto(e); prsty.set(e.pointerId, p);
    if (prsty.size === 2) { tah = null; od = null; const [a, b] = [...prsty.values()]; stipnuti = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; spinavy = true; return; }
    if (prsty.size > 2) return;
    if (e.button === 1 || S.stav !== 'stavba') { tah = { typ: 'posun', p }; e.preventDefault(); return; }
    if (uc.typ) { const q = podBodem(...p, e.pointerType === 'touch' ? 22 : 0); if (q.uzel >= 0 || q.prut >= 0) { tah = null; uc.klik(q); } else tah = { typ: 'posun', p }; return; }
    const w = pl.doSveta(...p), c = chyt(...w);
    if (e.button === 2) { if (od) { od = null; spinavy = true; return; } const q = podBodem(...p); if (q.prut >= 0) zmen(m => { M.smazPruty(m, [q.prut]); }); return; }
    if (S.nastroj === 'stavet') { if (!c) { tah = { typ: 'posun', p }; return; } kurzor = c; if (od) tah = { typ: 'dokonci', p }; else { od = c; tah = { typ: 'prut', p }; } }
    else if (S.nastroj === 'vybrat') { const q = podBodem(...p, e.pointerType === 'touch' ? 22 : 0); if (q.uzel >= 0) { vyber(-1, q.uzel); tah = { typ: 'uzel', i: q.uzel, p, pred: JSON.stringify(S.most) }; } else if (q.prut >= 0) { vyber(q.prut, -1); tah = null; } else { vyber(-1, -1); tah = { typ: 'posun', p }; } }
    else if (S.nastroj === 'mazat') { tah = { typ: 'guma' }; guma(p, e); }
    else if (S.nastroj === 'podpora' && c) prepniPodporu(c);
    spinavy = true;
  });
  function guma(p, e) { const q = podBodem(...p, e.pointerType === 'touch' ? 18 : 10); if (q.prut >= 0) zmen(m => { M.smazPruty(m, [q.prut]); }); }
  cv.addEventListener('pointermove', e => {
    const p = misto(e); if (prsty.has(e.pointerId)) prsty.set(e.pointerId, p);
    if (stipnuti && prsty.size === 2) { const [a, b] = [...prsty.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pl.posun(s[0] - stipnuti.s[0], s[1] - stipnuti.s[1]); if (stipnuti.d > 8) pl.lupa(s[0], s[1], d / stipnuti.d); stipnuti = { d, s }; spinavy = true; return; }
    if (tah && tah.typ === 'posun') { pl.posun(p[0] - tah.p[0], p[1] - tah.p[1]); tah.p = p; spinavy = true; return; }
    if (tah && tah.typ === 'guma') { guma(p, e); return; }
    if (tah && tah.typ === 'uzel') { const c = chyt(...pl.doSveta(...p)); if (c && Math.hypot(p[0] - tah.p[0], p[1] - tah.p[1]) > 6) { tah.cil = c; S.most.uzly[tah.i] = c; vyp.st = M.statika(S.most, vyp.trasa.ok ? polohaS() : null); vyp.trasa = M.trasa(S.most); spinavy = true; } return; }
    const c = S.stav === 'stavba' && !uc.typ && (S.nastroj === 'stavet' || S.nastroj === 'podpora') ? chyt(...pl.doSveta(...p)) : null; if (JSON.stringify(c) !== JSON.stringify(kurzor)) { kurzor = c; spinavy = true; }
  });
  function pust(e) {
    const p = misto(e); prsty.delete(e.pointerId); if (stipnuti) { if (prsty.size < 2) stipnuti = null; tah = null; return; }
    const t = tah; tah = null; if (!t) return;
    if (t.typ === 'uzel') { const cil = t.cil; S.most = JSON.parse(t.pred); if (S.rezim === 'dilna') S.dilna = S.most; if (cil) { zmen(m => M.presunUzel(m, t.i, cil[0], cil[1])); const j = M.najdiUzel(S.most, cil[0], cil[1]); vyber(-1, j); } else vyber(-1, t.i); return; }
    if (t.typ === 'prut' || t.typ === 'dokonci') {
      const c = chyt(...pl.doSveta(...p)) || kurzor, posun = Math.hypot(p[0] - t.p[0], p[1] - t.p[1]) > 8, stejny = c && od && c[0] === od[0] && c[1] === od[1];
      if (!c || !od) { od = null; } else if (stejny) { if (t.typ === 'dokonci' || posun) od = null; }        // klepnutí: čeká se na druhý bod
      else { const a = od; if (postav(a, c)) od = t.typ === 'dokonci' && !posun ? c : null; else od = null; }  // klepáním se staví řetěz
      if (e.pointerType === 'touch') kurzor = null; spinavy = true;
    }
  }
  cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', e => { prsty.delete(e.pointerId); stipnuti = null; if (tah && tah.typ === 'uzel') { S.most = JSON.parse(tah.pred); if (S.rezim === 'dilna') S.dilna = S.most; prepocti(); } tah = null; od = null; spinavy = true; });
  cv.addEventListener('pointerleave', () => { if (!tah) { kurzor = null; spinavy = true; } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = misto(e); pl.lupa(p[0], p[1], Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); spinavy = true; }, { passive: false });

  /* ---------------- vzorové mosty ---------------- */
  const VZORY = {
    vesadlo: { L: 8, n: 2, h: 2, vozidlo: 'osobni', drevo: true, text: ['Nejjednodušší příhrada: dvě tlačené vzpěry a uprostřed tažený sloupek, který drží mostovku. Tesaři tak stavěli krovy i krátké mosty.', 'Sloupek vypadá jako podpora, ve skutečnosti ale visí – proto se mu říká věšák.'] },
    vzperadlo: { L: 8, n: 2, h: 3, vozidlo: 'dodavka', drevo: true, text: ['Věšadlo obrácené vzhůru nohama: vzpěry podpírají mostovku zespodu a opírají se do břehů.', 'Oba šikmé pruty jsou tlačené a do skály tlačí i vodorovně. Potřebují tedy pevné kotvy.'] },
    warren: { L: 24, n: 6, h: 3, text: ['Řada stejných trojúhelníků bez svislic. Britský patent z roku 1848 mají James Warren a Willoughby Monzani.', 'Sousední šikmé pruty se střídají v tahu a tlaku. Málo prutů a málo styčníků dělá most levný; mezi styčníky ale zůstávají dlouhá pole mostovky.'] },
    warrens: { L: 24, n: 6, h: 4, text: ['Warrenův nosník s přidanými svislicemi. Svislice samy nesou málo, zkracují ale pole mostovky i vzpěrnou délku tlačeného pásu.'] },
    pratt: { L: 24, n: 6, h: 4, text: ['Šikmé pruty klesají směrem ke středu mostu, takže jsou při rovnoměrném zatížení tažené. Tlačené jsou kratší svislice, které se tak snadno nevybočí.', 'Patent z roku 1844 mají Thomas a Caleb Prattovi. Pro ocel je to výhodné uspořádání, proto se velmi rozšířilo. Těžké vozidlo mimo střed může některou úhlopříčku i stlačit.'] },
    howe: { L: 24, n: 6, h: 4, drevoDiag: true, text: ['Zrcadlově obrácený Prattův nosník: šikmé pruty stoupají ke středu a jsou tlačené, svislice jsou tažené.', 'William Howe ho patentoval v roce 1840. Hodil se pro dřevo se železnými táhly: dřevěné vzpěry nesly tlak a svislé železné tyče tah.'] },
    parabola: { L: 24, n: 6, h: 5, text: ['Horní pás sleduje průběh ohybového momentu, a proto je v něm po celé délce skoro stejná síla. Mostovka funguje jako táhlo, které drží paty oblouku u sebe.', 'Při rovnoměrném zatížení mají úhlopříčky malou práci; potřebné jsou hlavně tehdy, když vozidlo stojí na jedné straně.'] },
    oblouk: { L: 24, n: 6, h: 5, text: ['Oblouk pracuje hlavně v tlaku a rozpírá se do skály. Podívejte se ve výpočtovém listu na vodorovné reakce – u nosníků s posuvnou podporou jsou nulové.', 'Úhlopříčky drží tvar, když vozidlo stojí jen na jedné polovině mostu.'] },
    zaveseny: { L: 32, n: 8, h: 8, vozidlo: 'dodavka', text: ['Mostovka visí na šikmých lanech ze sloupů. Lana na opačné straně kotví sloupy do břehu.', 'Lana táhnou mostovku vodorovně ke sloupům, takže je tlačená. Nezatížené lano se povolí a výpočet ho vynechá.'] },
  };
  let vz = null;
  function vzorMost() {
    const p = VZORY[vz.typ], a = vz.L / vz.n, pul = vz.typ === 'warren' ? a / 2 : a, krok = [2, 1, 0.5].find(k => [pul, vz.h].every(q => Math.abs(q / k - Math.round(q / k)) < 1e-6)) || 0.5, L = vz.L, h = vz.h;
    const st = { vozidlo: vz.vozidlo, krok, hloubka: 8, ymax: Math.max(8, h + 2) };
    if (vz.typ === 'oblouk') { st.hloubka = h + 5; st.kotvy = [[0, 0, 'p'], [L, 0, 'k'], [0, -h - krok, 'p'], [L, -h - krok, 'p']]; } if (vz.typ === 'vzperadlo') { st.hloubka = h + 4; st.kotvy = [[0, 0, 'p'], [L, 0, 'k'], [0, -h, 'p'], [L, -h, 'p']]; }
    if (vz.poloha === 'horni') st.hloubka = Math.max(8, h + 3);
    if (vz.typ === 'zaveseny') { const k = Math.round(Math.max(4, L / 4) / krok) * krok; Object.assign(st, { kotvy: [[0, 0, 'p'], [L, 0, 'k'], [-k, 0, 'p'], [L + k, 0, 'p']], xmin: -k - 2, xmax: L + k + 2 }); vz.kotveni = k; }
    const v = M.VOZIDLA[vz.vozidlo], deck = v.vlak ? 'm3' : v.hmotnost < 3 ? 'm1' : 'm2', pr = p.drevo ? { deck, pas: 'd18', diag: 'd18', svis: 'd14' } : p.drevoDiag ? { deck, pas: 'a120', diag: 'd18', svis: 'a80' } : { deck };
    const m = M.sablona(M.prazdny(L, st), { typ: vz.typ, poli: vz.n, h, poloha: vz.poloha, kotveni: vz.kotveni, pata: h + krok, profily: pr }), n = M.navrhni(m, { mostovka: true }); n.most.nazev = I18N.t(M.SABLONY[vz.typ]) + ` ${L} m`; return n;
  }
  function vypisVzory() {
    $('vzSeznam').innerHTML = Object.keys(M.SABLONY).map(k => `<button class="volba" data-vzor="${k}" aria-pressed="${k === vz.typ}">${esc(M.SABLONY[k])}</button>`).join('');
    const p = VZORY[vz.typ], pocty = []; for (let n = 2; n <= 20; n++) { const a = vz.L / n; if (a <= 6 && a >= 1 && (a * (vz.typ === 'warren' ? 1 : 2)) % 1 === 0 && (!['vesadlo', 'vzperadlo'].includes(vz.typ) || n % 2 === 0) && (vz.typ !== 'vesadlo' || n === 2)) pocty.push(n); }
    if (!pocty.includes(vz.n)) vz.n = pocty.reduce((a, b) => Math.abs(b - vz.n) < Math.abs(a - vz.n) ? b : a, pocty[0]); const n = vzorMost(), m = n.most, st = M.statika(m, m.teren.L / 2 + M.VOZIDLA[m.vozidlo].rozvor / 2), lichy = ['vesadlo', 'vzperadlo'].includes(vz.typ), smer = !['vesadlo', 'vzperadlo', 'oblouk', 'zaveseny'].includes(vz.typ);
    vz.navrh = m; const o = n.obalka;
    $('vzDetail').innerHTML = `<div class="obr">${V.svg(V.vykres(m, st, 190, 84), { bezRozmeru: true })}</div>${p.text.map(t => `<p>${esc(t)}</p>`).join('')}
      <div class="pole"><label>Rozpětí [m]<select id="vzL">${(lichy ? [4, 6, 8, 10, 12] : [12, 16, 20, 24, 28, 32, 40, 48]).map(x => `<option${x === vz.L ? ' selected' : ''}>${x}</option>`).join('')}</select></label><label>Počet polí<select id="vzN">${pocty.map(x => `<option${x === vz.n ? ' selected' : ''}>${x}</option>`).join('')}</select></label><label>Výška [m]<select id="vzH">${[1, 2, 3, 4, 5, 6, 8, 10, 12].map(x => `<option${x === vz.h ? ' selected' : ''}>${x}</option>`).join('')}</select></label>${smer ? `<label>Mostovka<select id="vzP"><option value="dolni"${vz.poloha !== 'horni' ? ' selected' : ''}>dole</option><option value="horni"${vz.poloha === 'horni' ? ' selected' : ''}>nahoře</option></select></label>` : ''}<label>Vozidlo<select id="vzV">${Object.keys(M.VOZIDLA).map(k => `<option value="${k}"${k === vz.vozidlo ? ' selected' : ''}>${esc(M.VOZIDLA[k].nazev)}</option>`).join('')}</select></label></div>
      <p>${n.ok ? `Profily navrhla dílna: nejvyšší využití ${cislo(o.vyuziti * 100, 0)} %, průhyb ${cislo(o.pruhyb * 1000, 1)} mm, cena ${kc(M.cena(m).celkem)}.` : 'V těchto rozměrech most vozidlo neunese ani s největšími profily. Zkuste jinou výšku nebo víc polí.'} Na obrázku jsou síly v kN s vozidlem uprostřed.</p><div class="rada"><button class="tl hlavni-tl" data-prikaz="postavVzor">Postavit v dílně</button></div>`;
    for (const [id, k] of [['vzL', 'L'], ['vzN', 'n'], ['vzH', 'h'], ['vzP', 'poloha'], ['vzV', 'vozidlo']]) if ($(id)) $(id).onchange = e => { vz[k] = k === 'poloha' || k === 'vozidlo' ? e.target.value : +e.target.value; vypisVzory(); $(id).focus(); };
  }
  function vyberVzor(t) { const p = VZORY[t]; vz = { typ: t, L: p.L, n: p.n, h: p.h, poloha: 'dolni', vozidlo: p.vozidlo || 'nakladak' }; vypisVzory(); }

  /* ---------------- výstupy ---------------- */
  const jmeno = p => (S.most.nazev || (S.uloha && S.uloha.nazev) || 'most').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase().slice(0, 50) + '.' + p;
  function stahni(data, soubor, typ) { const b = data instanceof Blob ? data : new Blob([data], { type: typ }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = soubor; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function podklady() { const m = S.most; if (!m.pruty.length) { Dialog.chyba('Nejdřív něco postavte.'); return null; } const st = vyp.st && vyp.st.ok ? vyp.st : null, ob = vyp.trasa.ok ? M.obalka(m) : null; return { v: V.vykres(m, st, 182, 88), l: V.list(m, ob, st, { datum: I18N.datum(new Date(), { day: 'numeric', month: 'numeric', year: 'numeric' }) }) }; }
  const listHtml = p => `<div class="obr">${V.svg(p.v, { bezRozmeru: true })}</div>` + V.html(p.l);
  const skript = s => new Promise((ok, zle) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => zle(new Error(s)); document.head.appendChild(e); });
  async function pdf() {
    const p = podklady(); if (!p) return;
    try { if (!window.jspdf) await skript('lib/jspdf.umd.min.js'); const F = 'LiberationSans-Regular.ttf'; if (!(window.FONTY_JS || {})[F]) await skript('stitky_panely/fonty/' + F + '.js').catch(() => {}); stahni(V.pdf(window.jspdf.jsPDF, p.v, p.l, { nadpis: S.most.nazev || 'Most', pismo: (window.FONTY_JS || {})[F] }).output('blob'), jmeno('pdf')); }
    catch (e) { console.error(e); Dialog.chyba('PDF se nepodařilo vytvořit.'); }
  }
  function tisk() { const p = podklady(); if (!p) return; $('tisk').innerHTML = `<h1>${esc(S.most.nazev || 'Most')}</h1>` + listHtml(p); setTimeout(() => window.print(), 60); }
  const b64 = u8 => { let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const z64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const proud = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
  const zabal = async d => b64(await proud(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream('deflate-raw'))), stranka = () => location.href.split('#')[0].split('?')[0];
  async function doSchranky(adresa, hlaska) { try { await navigator.clipboard.writeText(typeof adresa === 'string' ? adresa : await adresa()); Dialog.info(hlaska); return true; } catch (e) { Dialog.chyba('Odkaz se nepodařilo zkopírovat.'); return false; } }
  const odkaz = () => doSchranky(async () => stranka() + '#m=' + await zabal(S.most), 'Odkaz na most je ve schránce.');
  const odkazUkolu = u => doSchranky(async () => stranka() + '#u=' + await zabal(u.data), 'Odkaz na úkol je ve schránce.');
  function pridejVlastni(u, moje) { if (uloziste) vlastni = ctiVlastni(); let z = vlastni.find(x => x.id === u.id); if (!z) { z = { id: u.id, data: u.data, kdy: Date.now() }; if (moje) z.moje = 1; vlastni.unshift(z); if (vlastni.length > 80) vlastni.length = 80; } zapis(KLIC_VLASTNI, vlastni); return z; }
  async function zOdkazu() {                // #m= most, #u= úkol, #d= výzva dne
    const h = location.hash.match(/^#([mu])=(.*)$/), d0 = location.hash.match(/^#d=(\d{4}-\d\d-\d\d)$/); if (!h && !d0) return false; const uklidit = () => history.replaceState(null, '', location.pathname + location.search);
    if (d0) { uklidit(); const u = najdiUkol('den-' + d0[1]); if (!u) { Dialog.chyba('Tahle výzva ještě není otevřená.'); return false; } if (S.rezim === 'ukoly') uloz(); otevriUkol(u); return true; }
    try {
      if (!/^[\w-]{1,60000}$/.test(h[2])) throw new Error('neúplné'); const d = await proud(z64(h[2]), new DecompressionStream('deflate-raw')); if (d.length > 400000) throw new Error('velké'); const data = JSON.parse(new TextDecoder().decode(d));
      if (h[1] === 'm') { const m = M.over(data), nas = S.dilna; if (!nas || U.otisk(nas) !== U.otisk(m)) odloz(nas, 'Rozestavěný most'); doDilny(m); } else { const u = VY.prevezmi(data); if (S.rezim === 'ukoly') uloz(); pridejVlastni(u); otevriUkol(u); } uklidit(); return true;
    } catch (e) { uklidit(); Dialog.chyba(h[1] === 'm' ? 'Odkaz na most je poškozený.' : 'Odkaz na úkol je poškozený.'); return false; }
  }
  function vypisUlozene() { $('ulozeneTelo').innerHTML = ulozene.length ? ulozene.map(z => `<div class="radek-ul"><span><b data-i18n="ne">${esc(z.nazev)}</b><small>${`${+(z.m.teren || {}).L || '?'} m · ${z.kdy ? I18N.datum(new Date(z.kdy), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '–'}`}</small></span><button class="tl" data-otevri="${esc(z.id)}">Otevřít</button><button class="tl" data-smaz="${esc(z.id)}" aria-label="Smazat uložený most">🗑</button></div>`).join('') : '<p>Zatím tu nic není. Most uložíte v nabídce Most → Uložit do prohlížeče.</p>'; }
  async function ulozit() {
    const n = await Dialog.zeptej('Název mostu', S.most.nazev || (S.uloha ? S.uloha.nazev : '')); if (!n || !n.trim()) return; if (uloziste) ulozene = ctiUlozene(); const nazev = n.trim().slice(0, 60), stary = ulozene.find(z => z.nazev === nazev);
    if (stary && !await Dialog.potvrd('Most s tímto názvem už je uložený. Přepsat ho?')) return;
    const m = klon(S.most); m.nazev = nazev; if (stary) { stary.m = m; stary.kdy = Date.now(); } else ulozene.unshift({ id: String(Date.now()), nazev, kdy: Date.now(), m });
    if (S.rezim === 'dilna') { S.most.nazev = nazev; $('sNazev').value = nazev; ulozPozdeji(); } if (zapis(KLIC_ULOZENE, ulozene)) Dialog.info('Most je uložený.');
  }

  /* ---------------- příkazy ---------------- */
  const otevriOkno = id => { document.querySelectorAll('dialog.okno[open]').forEach(d => d.close()); $(id).showModal(); };
  const P = {
    zpet: () => vrat(zpetne, dopredne), znovu: () => vrat(dopredne, zpetne), celek, vetsi: () => { pl.lupa(pl.W / 2, pl.H / 2, 1.3); spinavy = true; }, mensi: () => { pl.lupa(pl.W / 2, pl.H / 2, 1 / 1.3); spinavy = true; },
    novy: async () => { if (S.rezim === 'ukoly') return doDilny(M.prazdny(20, { vozidlo: 'nakladak', hloubka: 7 })); zmen(m => { m.uzly = []; m.pruty = []; m.nazev = ''; m.prekazky = []; }); naplnStaveniste(); },
    vzory: () => { if (!vz) vyberVzor('pratt'); else vypisVzory(); otevriOkno('dVzory'); }, postavVzor: () => { $('dVzory').close(); doDilny(vz.navrh); S.podil = 0.5; jenPoloha(); },
    ulozit, ulozene: () => { vypisUlozene(); otevriOkno('dUlozene'); }, soubor: () => stahni(JSON.stringify(Object.assign({ typ: 'mosty', verze: 1 }, S.most)), jmeno('json'), 'application/json'), otevrit: () => $('soubor').click(), odkaz,
    list: () => { const p = podklady(); if (p) { $('listTelo').innerHTML = listHtml(p); otevriOkno('dList'); } }, pdf, tisk, csv: () => { const p = podklady(); if (p) stahni(V.csv(p.l), jmeno('csv'), 'text/csv;charset=utf-8'); }, svg: () => { const p = podklady(); if (p) stahni(V.svg(V.vykres(S.most, vyp.st && vyp.st.ok ? vyp.st : null, 277, 180)), jmeno('svg'), 'image/svg+xml'); }, png: () => { kresli(); pl.obrazek().toBlob(b => stahni(b, jmeno('png')), 'image/png'); },
    zrcadlo: () => { if (Math.abs(S.most.teren.y1 || 0) > 1e-6) return Dialog.chyba('Zrcadlit jde jen most se stejně vysokými břehy.'); if (zmen(m => M.zrcadli(m))) Dialog.info('Pravá polovina je teď stejná jako levá.'); },
    navrh: () => { const n = M.navrhni(S.most, { mostovka: true, materialy: null }); if (n.duvod) return Dialog.chyba(n.duvod); const pred = M.cena(S.most).celkem; zmen(m => { m.pruty = n.most.pruty; }); const c = M.cena(S.most).celkem; if (n.ok) Dialog.info(c === pred ? 'Profily už jsou navržené nejlépe, jak dílna umí.' : `Profily jsou navržené: ${kc(pred)} → ${kc(c)}.`); else Dialog.chyba('Ani největší profily nestačí. Změňte tvar: vyšší nosník, kratší pole.'); },
    profilVse: () => { const q = M.PROFILY[S.pid]; if (zmen(m => { m.pruty.forEach(p => { if (!!M.PROFILY[p[2]].deck === !!q.deck && !!M.PROFILY[p[2]].lano === !!q.lano) p[2] = S.pid; }); })) Dialog.info('Profil je vyměněný.'); },
    smazVse: async () => { if (S.most.pruty.length && await Dialog.potvrd('Smazat celý most? Zpět ho vrátí tlačítko ↶.')) zmen(m => { m.uzly = []; m.pruty = []; }); },
    smazVyber: () => { const p = S.vybrPrut, u = S.vybrUzel; if (p >= 0) zmen(m => { M.smazPruty(m, [p]); }); else if (u >= 0) zmen(m => { M.smazPruty(m, m.pruty.map((q, i) => q[0] === u || q[1] === u ? i : -1).filter(i => i >= 0)); }); panely(); },
    predchozi: () => { if (S.uloha.cislo > 1) { uloz(); otevriUkol(U.ULOHY[S.uloha.cislo - 2]); } }, dalsi: () => { if (S.uloha.cislo < U.ULOHY.length) { uloz(); otevriUkol(U.ULOHY[S.uloha.cislo]); } }, odZnova: () => { zmen(m => { const z = U.zacatek(S.uloha); m.uzly = z.uzly; m.pruty = z.pruty; }); },
    vzorReseni: async () => { if (await Dialog.potvrd('Ukázat vzorové řešení? Váš most nahradí, ale vrátíte ho tlačítkem ↶.')) { const r = S.uloha.reseni(), z = zaznam(S.uloha); z.v = 1; zmen(m => { m.uzly = r.uzly; m.pruty = r.pruty; }); } },
    keStavbe: () => zastavAPrepocti(), znovuZkouska: () => { zastavAPrepocti(); vyzkousej(); }, ukazVinika: () => { const p = jizda && jizda.z.prvni; if (!p) return; S.podil = Math.min(1, (p.s || 0) / rozsah()); S.vliv = Math.max(0, M.stavy(S.most).findIndex(v => p.stav && v.t === p.stav.t && v.v === p.stav.v)); naplnStaveniste(); zastavAPrepocti(); nastroj('vybrat'); vyber(p.prut, -1); jenPoloha(); },
    napoveda: () => otevriOkno('dPomoc'), porovnat: () => okna.porovnat(), optimal: () => okna.optimal(), zadat: () => okna.zadat(), konecVyuky: () => uc.zavri(),
    sdilet: () => { const u = S.uloha, z = zaznam(u, true); doSchranky(`${I18N.t('Mostní dílna')}, ${I18N.t('výzva dne')} ${denText(u.datum)}: ${hvezdy(z.h || 0)} ${kc(z.c || vyp.cena.celkem)}\n${stranka()}#d=${u.datum}`, 'Výsledek je ve schránce.'); },
  };
  function zastavAPrepocti() { zastav(); prepocti(); }
  function zavriNabidky() { document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  document.addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if ((b = q('[data-nabidka]'))) { const n = $(b.dataset.nabidka), bylo = !n.hidden; zavriNabidky(); if (!bylo) { n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; } return; }
    if ((b = q('[data-volba]'))) { const k = b.dataset.volba; S.volby[k] = !S.volby[k]; b.setAttribute('aria-pressed', S.volby[k]); ulozPozdeji(); spinavy = true; return; }
    if ((b = q('[data-vyuka]'))) { zavriNabidky(); if (S.stav !== 'stavba') zastavAPrepocti(); return uc.otevri(b.dataset.vyuka); }
    if ((b = q('[data-okno]'))) return okna.ukoly(b.dataset.okno);
    if ((b = q('[data-prikaz]'))) { if (b.disabled) return; const f = P[b.dataset.prikaz]; zavriNabidky(); if (f) f(); return; }
    if (!q('.nabidka')) zavriNabidky();
    if ((b = q('[data-zavri]'))) return b.closest('dialog').close();
    if (e.target.matches && e.target.matches('dialog.okno')) return e.target.close();
    if ((b = q('[data-nastroj]'))) return nastroj(b.dataset.nastroj);
    if ((b = q('[data-pid]'))) { S.pid = b.dataset.pid; vypisMaterial(); nastroj('stavet'); ulozPozdeji(); document.querySelector(`[data-pid="${S.pid}"]`).focus(); return; }
    if ((b = q('[data-skupina]'))) { const k = b.dataset.skupina, pov = povolene(), r = M.RADY[k].filter(id => !pov || pov.includes(id)); S.pid = r[Math.min(r.length - 1, k === 'deck' ? 1 : k === 'lano' ? 1 : 2)]; if (k === 'deck' && !pov) S.pid = 'm2'; vypisMaterial(); nastroj('stavet'); ulozPozdeji(); return; }
    if ((b = q('#tabPruty tr[data-prut]'))) { nastroj('vybrat'); vyber(+b.dataset.prut, -1); return; }
    if ((b = q('[data-uloha]'))) { $('dUkoly').close(); if (S.rezim === 'ukoly') uloz(); return otevriUkol(U.podle(b.dataset.uloha)); }
    if ((b = q('[data-vzor]'))) return vyberVzor(b.dataset.vzor);
    if ((b = q('[data-otevri]'))) { const z = ulozene.find(x => x.id === b.dataset.otevri); try { const m = M.over(klon(z.m)); $('dUlozene').close(); doDilny(m); } catch (x) { Dialog.chyba('Uložený most je poškozený.'); } return; }
    if ((b = q('[data-smaz]'))) { const id = b.dataset.smaz; Dialog.potvrd('Smazat uložený most?').then(a => { if (a) { ulozene = (uloziste ? ctiUlozene() : ulozene).filter(z => z.id !== id); zapis(KLIC_ULOZENE, ulozene); vypisUlozene(); } }); }
  });
  $('tlUkoly').onclick = () => okna.ukoly('karty'); $('tlDilna').onclick = () => { if (S.rezim !== 'dilna') doDilny(); };
  $('tlZkouska').onclick = () => { if (S.stav === 'stavba') vyzkousej(); else zastavAPrepocti(); };
  $('tlRychlost').onclick = () => { const r = [0.5, 1, 2, 4]; S.rychlost = r[(r.indexOf(S.rychlost) + 1) % 4]; $('tlRychlost').textContent = `${cislo(S.rychlost, S.rychlost % 1 ? 1 : 0)}×`; ulozPozdeji(); };
  $('poloha').oninput = e => { S.podil = e.target.value / 1000; jenPoloha(); }; $('poloha').onchange = ulozPozdeji;
  for (const id of ['sNazev', 'sL', 'sY1', 'sH', 'sKrok', 'sVozidlo', 'sDyn', 'sSouc', 'sVitr', 'sPlus', 'sMinus', 'sSirka', 'sKrajina']) $(id).addEventListener('change', () => zmenStaveniste(id));
  $('sStav').onchange = e => { S.vliv = +e.target.value; jenPoloha(); };
  $('sKrajina').innerHTML = MOSTY_KRAJINA.NALADY.map((k, i) => `<option value="${i}">${k.nazev}</option>`).join('');
  $('sVozidlo').innerHTML = Object.keys(M.VOZIDLA).map(k => `<option value="${k}">${esc(M.VOZIDLA[k].nazev)} (${cislo(M.VOZIDLA[k].hmotnost, 1)} t)</option>`).join('');
  $('soubor').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 2e6) throw new Error('Most je příliš velký.'); let d; try { d = JSON.parse(await f.text()); } catch (x) { throw new Error('Soubor neobsahuje most z Mostní dílny.'); } doDilny(M.over(d)); } catch (x) { Dialog.chyba(x.message); } };
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return; const pole = e.target.matches && e.target.matches('input:not([type=range]),select,textarea'), k = e.key;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) { const m = k.toLowerCase(); if (m === 's') { e.preventDefault(); ulozit(); } else if (m === 'p') { e.preventDefault(); tisk(); } else if (pole) return; else if (m === 'z') { e.preventDefault(); (e.shiftKey ? P.znovu : P.zpet)(); } else if (m === 'y') { e.preventDefault(); P.znovu(); } return; }
    if (k === 'F1') { e.preventDefault(); return P.napoveda(); }
    if (k === 'Escape') { zavriNabidky(); if (od) { od = null; spinavy = true; } else if (S.stav !== 'stavba') zastavAPrepocti(); else if (uc.typ) uc.zavri(); else vyber(-1, -1); return; }
    if (pole || e.altKey) return;
    if (k === ' ' && !(e.target.matches && e.target.matches('button'))) { e.preventDefault(); $('tlZkouska').click(); return; }
    if (k === '0') return celek(); if (k === '+') return P.vetsi(); if (k === '-') return P.mensi(); if (k === 'Delete' || k === 'Backspace') { if (S.vybrPrut >= 0 || S.vybrUzel >= 0) { e.preventDefault(); P.smazVyber(); } return; }
    if (uc.typ) { const d = { ArrowLeft: -1, ArrowRight: 1 }[k]; if (d && !(e.target.matches && e.target.matches('input'))) { e.preventDefault(); uc.dalsi(d); } return; }
    const n = { b: 'stavet', v: 'vybrat', e: 'mazat' }[k.toLowerCase()]; if (n) return nastroj(n);
    if (document.activeElement === cv && S.stav === 'stavba') {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
      if (d) { e.preventDefault(); const kr = S.most.krok, z = kurzor || [0, 0]; for (let i = 1; i < 30; i++) { const b = [z[0] + d[0] * kr * i, z[1] + d[1] * kr * i]; if (!M.vRozsahu(S.most, ...b)) break; if (!M.vTerenu(S.most, ...b)) { kurzor = b; break; } } kurzor = kurzor || [0, 0]; spinavy = true; }
      if (k === 'Enter' && kurzor) { e.preventDefault(); if (S.nastroj === 'podpora') return prepniPodporu(kurzor); if (!od) od = kurzor.slice(); else { const a = od; od = null; if (a[0] !== kurzor[0] || a[1] !== kurzor[1]) { const c = kurzor.slice(); if (postav(a, c)) od = c; kurzor = c; } } spinavy = true; }
    }
  });
  addEventListener('beforeunload', () => { if (ulozCas) uloz(); }); addEventListener('pagehide', () => { if (ulozCas) uloz(); });
  /* druhé okno: seznamy a hvězdy se převezmou hned; most v dílně jen tehdy, když ho tohle okno samo nezměnilo */
  addEventListener('storage', e => {
    const vse = e.key === null, otevreno = id => $(id).open;
    if (vse || e.key === KLIC_UKOLY) ukoly = ctiZaznamy(KLIC_UKOLY); if (vse || e.key === KLIC_VYZVY) vyzvy = ctiVyzvy(); if (vse || e.key === KLIC_VLASTNI) vlastni = ctiVlastni(); if (vse || e.key === KLIC_ULOZENE) { ulozene = ctiUlozene(); if (otevreno('dUlozene')) vypisUlozene(); }
    if ([KLIC_UKOLY, KLIC_VYZVY, KLIC_VLASTNI].includes(e.key) && otevreno('dUkoly')) okna.prekresli();
    if (e.key !== KLIC || !e.newValue || ulozCas || tah || S.stav !== 'stavba' || document.querySelector('dialog[open]') || JSON.stringify(S.dilna) !== dilnaMoje) return;
    let d, m; try { d = JSON.parse(e.newValue); m = M.over(klon(d.most)); } catch (x) { return; } const muj = JSON.stringify(S.dilna), novy = JSON.stringify(m); if (novy === muj) return;
    dilnaZnama = JSON.stringify(d.most); dilnaMoje = novy; S.dilna = m; if (S.rezim !== 'dilna') return; if (uc.typ) uc.zavri(); zpetne.push(muj); dopredne = []; S.most = m; od = null; vyber(-1, -1, true); naplnStaveniste(); prepocti();
  });
  addEventListener('resize', zavriNabidky);
  let mela = false; new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (r.width < 5) return; if (!mela || S.stav === 'stavba') celek(); mela = true; spinavy = true; }).observe(cv);
  new MutationObserver(() => { pl.barvy(); spinavy = true; }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });

  /* ---------------- výuka a okna (vlastní soubory) ---------------- */
  const api = { S, M, U, V, VY, $, esc, cislo, kN, kc, klon, cti, zapis, hvezdy, denText, vlivy, bezI, klid, get vyp() { return vyp; }, get ulozene() { return ulozene; }, get ukoly() { return ukoly; }, get vyzvy() { return vyzvy; }, get vlastni() { return vlastni; }, set vlastni(v) { vlastni = v; zapis(KLIC_VLASTNI, vlastni); }, ctiVlastni: () => uloziste ? ctiVlastni() : vlastni, srovnejVliv: () => { $('sStav').value = String(S.vliv); }, prepocti, jenPoloha, panely, zmen, nastavMost, doDilny, otevriUkol, najdiUkol, pridejVlastni, odkazUkolu, uloz, otevriOkno, vypisKarty, rozsah, prekresli: () => { spinavy = true; }, zrusVyber: () => vyber(-1, -1, true), zastavKresleni: () => { od = null; kurzor = null; } };
  uc = MOSTY_VYUKA_UI(api); okna = MOSTY_OKNA(api);

  /* ---------------- začátek ---------------- */
  pl.barvy(); const g = cti(KLIC, null) || {};
  dilnaZnama = jeObj(g.most) ? JSON.stringify(g.most) : ''; if (g.volby) for (const k of Object.keys(S.volby)) if (typeof g.volby[k] === 'boolean') S.volby[k] = g.volby[k];
  document.querySelectorAll('[data-volba]').forEach(b => b.setAttribute('aria-pressed', S.volby[b.dataset.volba]));
  if (Object.prototype.hasOwnProperty.call(M.PROFILY, g.pid)) S.pid = g.pid; if (g.podil >= 0 && g.podil <= 1) S.podil = g.podil; if ([0.5, 1, 2, 4].includes(g.rychlost)) { S.rychlost = g.rychlost; $('tlRychlost').textContent = `${cislo(S.rychlost, S.rychlost % 1 ? 1 : 0)}×`; }
  try { S.dilna = g.most ? M.over(g.most) : ukazka(); } catch (e) { S.dilna = ukazka(); } dilnaMoje = JSON.stringify(S.dilna);
  const u0 = g.rezim === 'ukoly' && najdiUkol(g.uloha); S.most = S.dilna;
  if (u0) otevriUkol(u0); else nastavMost(S.dilna);
  zOdkazu(); addEventListener('hashchange', zOdkazu); requestAnimationFrame(tik);
  window.MOSTY_UI = { S, pl, get vyp() { return vyp; }, get jizda() { return jizda; }, get od() { return od; }, get uc() { return uc; }, get okna() { return okna; }, otevriUkol, doDilny, najdiUkol };
})();
