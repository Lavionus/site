/* ============================================================
   odecty/ui.js – rozhraní Domácích odečtů (DOM, grafy, dialogy).
   Logika je v odecty/jadro.js (ODECTY_JADRO), fotky v odecty/uloziste.js.
   Data: localStorage['webapp_odecty'] (verze 2), fotky IndexedDB webapp_odecty/fotky.
   ============================================================ */
(function () {
  'use strict';
  const J = window.ODECTY_JADRO, F = window.ODECTY_FOTKY;
  const $ = id => document.getElementById(id);
  const dlg = () => window.Dialog;
  const tr = (t, p) => (window.I18N && I18N.t) ? I18N.t(t, p) : (p ? t.replace(/\{(\w+)\}/g, (m, k) => p[k] != null ? p[k] : m) : t);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const POHLEDY = ['prehled', 'odecty', 'grafy', 'naklady', 'meridla'];

  /* ---------- stav ---------- */
  let data = J.prazdna();
  let ukazka = false, skutecna = null;            // ukázka běží jen v paměti, skutečná data čekají stranou
  let nacteniSelhalo = false;
  const demoFotky = new Map();
  const grafy = {}, grafyCfg = {};
  let grafVelky = null;

  /* ---------- formátování ---------- */
  const LOC = () => { const l = (document.documentElement.lang || 'cs').toLowerCase(); return l.startsWith('cs') ? 'cs-CZ' : l; };
  function fmt(x, des) {
    if (x == null || !isFinite(x)) return '—';
    des = des == null ? 0 : des;
    return x.toLocaleString(LOC(), { minimumFractionDigits: des, maximumFractionDigits: des });
  }
  const fmtKc = x => (x == null || !isFinite(x)) ? '—' : fmt(Math.round(x), 0) + ' Kč';
  function fmtDatum(s) { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${+d}. ${+m}. ${y}`; }
  const fmtDen = d => fmtDatum(J.iso(d));
  function mesicNazev(m, kratce) {
    try { return new Intl.DateTimeFormat(LOC(), { month: kratce ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, m - 1, 1))).replace(/\.$/, ''); }
    catch (e) { return String(m); }
  }
  const ymNazev = (ym, kratce) => { const [y, m] = ym.split('-').map(Number); return mesicNazev(m, kratce) + ' ' + y; };
  const des = m => J.desetinna(m);
  const desDen = m => Math.min(3, J.desetinna(m) + 1);
  const procenta = (a, b) => (b ? (a - b) / b * 100 : null);
  function zmenaHtml(a, b, prijem) {
    const p = procenta(a, b);
    if (p == null || !isFinite(p)) return '';
    const cls = Math.abs(p) < 3 ? 'ztlum' : ((p > 0) !== !!prijem ? 'minus' : 'plus');
    return `<span class="${cls}">${p > 0 ? '▲ +' : p < 0 ? '▼ ' : '≈ '}${fmt(p, 1)} %</span>`;
  }

  /* ---------- barvy (CSS proměnné, obě témata) ---------- */
  function cssVar(n, f) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || f; }
  const kKlic = k => (!k || String(k).startsWith('m:') || !J.KOMODITY[k]) ? 'vlastni' : k;
  const kVar = k => `var(--k-${kKlic(k)})`;
  const kHex = k => cssVar('--k-' + kKlic(k), '#888888');
  const rokHex = i => cssVar('--rok-' + Math.min(4, i), '#9e9e9e');
  function alfa(c, a) {
    const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
    if (m) { const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
    const r = /rgba?\(([^)]+)\)/.exec(c);
    if (r) { const p = r[1].split(/[ ,/]+/).filter(Boolean); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
    return c;
  }

  /* ---------- data a úložiště ---------- */
  const obj = () => data.objekty.find(o => o.id === data.nastaveni.objekt) || null;
  const meridlaObj = sArchivem => obj() ? J.meridlaObjektu(data, obj().id, sArchivem !== false) : [];
  const merById = id => data.meridla.find(m => m.id === id);
  const odecetById = id => data.odecty.find(o => o.id === id);
  const odectyMeridla = id => data.odecty.filter(o => o.meridloId === id);
  const posledniOdecet = m => { const r = odectyMeridla(m.id); return r.length ? r[r.length - 1] : null; };
  const nast = () => data.nastaveni;

  function uloz() {
    if (ukazka) return true;
    if (nacteniSelhalo) { dlg().chyba('Uložená data se nepodařilo načíst, proto se změny neukládají (aby se nic nepřepsalo). Obnovte je z exportu.'); return false; }
    try { localStorage.setItem(J.KLIC, JSON.stringify(data)); return true; }
    catch (e) { dlg().chyba('Uložení se nezdařilo: ' + (e && e.message || e)); return false; }
  }
  function ulozTiche() {                         // jen nastavení zobrazení – bez hlášek
    if (ukazka || nacteniSelhalo) return;
    try { localStorage.setItem(J.KLIC, JSON.stringify(data)); } catch (e) { /* nevadí */ }
  }
  function nacti() {
    let raw = null;
    try { raw = localStorage.getItem(J.KLIC); } catch (e) { /* zablokované úložiště */ }
    if (raw) {
      try { data = J.normalizuj(JSON.parse(raw)); }
      catch (e) { nacteniSelhalo = true; data = J.prazdna(); dlg().chyba('Uložená data jsou poškozená a nejdou načíst.'); }
      return;
    }
    let stary = null;
    try { stary = localStorage.getItem(J.STARY_KLIC); } catch (e) { /* nic */ }
    if (!stary) { data = J.prazdna(); return; }
    try {
      data = J.migrujV1(JSON.parse(stary));
      localStorage.setItem(J.KLIC, JSON.stringify(data));
      if (localStorage.getItem(J.KLIC)) localStorage.removeItem(J.STARY_KLIC);    // starý klíč až po úspěšném zápisu
      dlg().info(`Data z původní verze stránky převedena: ${data.odecty.length} odečtů v objektu „Domácnost“.`);
    } catch (e) {
      data = J.prazdna();
      dlg().chyba('Převod starých dat se nezdařil: ' + (e && e.message || e));
    }
  }

  /* fotky – v ukázce jen v paměti */
  async function ulozFoto(blob) {
    const id = J.noveId('f');
    if (ukazka) demoFotky.set(id, blob); else await F.uloz(id, blob);
    return id;
  }
  async function nactiFoto(id) {
    if (demoFotky.has(id)) return demoFotky.get(id);
    if (ukazka) return null;
    try { return await F.nacti(id); } catch (e) { return null; }
  }
  function smazFoto(id) {
    if (!id) return;
    if (demoFotky.has(id)) { demoFotky.delete(id); return; }
    if (!ukazka) F.smaz(id).catch(() => {});
  }
  async function uklidFotky() {                  // smaže fotky, na které už žádný odečet neodkazuje
    if (ukazka) return;
    try {
      const pouzite = new Set(data.odecty.map(o => o.foto).filter(Boolean));
      for (const k of await F.klice()) if (!pouzite.has(k)) await F.smaz(k);
    } catch (e) { /* IndexedDB nedostupná */ }
  }

  /* ---------- stahování ---------- */
  function stahni(nazev, obsah, typ) {
    const b = obsah instanceof Blob ? obsah : new Blob([obsah], { type: typ });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nazev;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  const slug = s => J.bezDiakritiky(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'odecty';
  const dnesIso = () => J.iso(J.dnes());

  /* ---------- lišta a nabídky ---------- */
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => {
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', e => {
      e.stopPropagation();
      const n = $(b.dataset.nabidka), bylo = !n.hidden;
      zavriNabidky();
      if (bylo) return;
      n.hidden = false; b.setAttribute('aria-expanded', 'true');
      const r = b.getBoundingClientRect();
      n.style.top = (r.bottom + 4) + 'px';
      n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
      const prvni = n.querySelector('button:not(:disabled)'); if (prvni) prvni.focus();
    });
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) { e.stopPropagation(); zavriNabidky(); return prikaz(b.dataset.prikaz, b); }
    const p = e.target.closest('[data-pohled]');
    if (p) { zavriNabidky(); return prepniPohled(p.dataset.pohled); }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', zavriNabidky);
  document.querySelectorAll('[data-zavrit]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  function vykresliListu() {
    const sel = $('selObjekt');
    sel.innerHTML = data.objekty.length
      ? data.objekty.map(o => `<option value="${esc(o.id)}">${esc(o.nazev)}</option>`).join('')
      : '<option value="">(žádný objekt)</option>';
    sel.value = data.nastaveni.objekt || '';
    sel.disabled = !data.objekty.length;
    const n = meridlaObj().reduce((s, m) => s + odectyMeridla(m.id).length, 0);
    $('pocet').textContent = obj() ? `${meridlaObj(false).length} měřidel · ${n} odečtů` : '';
    document.querySelectorAll('[data-pohled]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pohled === aktivniPohled())));
    $('ukazkaPruh').hidden = !ukazka;
  }
  $('selObjekt').addEventListener('change', e => { data.nastaveni.objekt = e.target.value; uloz(); vse(); });

  const aktivniPohled = () => POHLEDY.includes(nast().pohled) ? nast().pohled : 'prehled';
  function prepniPohled(p) {
    if (!POHLEDY.includes(p)) return;
    nast().pohled = p; ulozTiche();
    POHLEDY.forEach(x => { $('v-' + x).hidden = x !== p; });
    vse();
    scrollTo({ top: 0 });
  }

  /* ---------- příkazy ---------- */
  const PRIKAZY = {
    novy: () => otevriOdecet({}),
    vymena: () => otevriVymenu(),
    napoveda: () => $('dlgNapoveda').showModal(),
    objNovy: () => novyObjekt(),
    objUpravit: () => upravObjekt(),
    objSmazat: () => smazObjekt(),
    meridloNove: () => otevriMeridlo(null),
    expJson: () => otevriExport(),
    impJson: () => { if (ukazka) return dlg().info('Během ukázky import nejde – nejdřív ukázku ukončete.'); $('souborJson').click(); },
    expCsvOdecty: () => exportCsv('odecty'),
    expCsvMesice: () => exportCsv('mesice'),
    impCsv: () => { if (!data.meridla.length) return dlg().info('Nejdřív založte měřidla – CSV se k nim přiřazuje podle názvu nebo výrobního čísla.'); $('souborCsv').click(); },
    tisk: () => otevriTisk(),
    ukazka: () => spustUkazku(),
    ukazkaKonec: () => ukonciUkazku(),
    smazatVse: () => smazatVse(),
    cenikNovy: () => otevriCenik(null),
    zalohaNova: () => otevriZalohu(null),
  };
  function prikaz(id, el) {
    if (PRIKAZY[id]) return PRIKAZY[id](el);
    // příkazy s parametrem: akce:id
    const [akce, arg] = id.split(':');
    const A = {
      upravOdecet: () => otevriOdecet({ upravit: arg }),
      smazOdecet: () => smazOdecet(arg),
      foto: () => ukazFoto(arg),
      upravMeridlo: () => otevriMeridlo(arg),
      vymenaMer: () => otevriVymenu(arg),
      grafMer: () => { nast().grafMer = arg; prepniPohled('grafy'); },
      odectyMer: () => { nast().odMer = arg; prepniPohled('odecty'); },
      novyMer: () => otevriOdecet({ meridlo: arg }),
      posun: () => posunMeridlo(arg, +el.dataset.smer),
      upravCenik: () => otevriCenik(arg),
      upravZalohu: () => otevriZalohu(arg),
      zoom: () => zvetsiGraf(arg),
      pohled: () => prepniPohled(arg),
    };
    if (A[akce]) return A[akce]();
  }

  /* ════════════════ PŘEHLED ════════════════ */
  function prazdnyUvod() {
    return `<div class="karta prazdne">
      <div class="ikona">📟</div>
      <h3>Evidence odečtů energií a vody</h3>
      <p>Zapisujte stavy elektroměru, vodoměrů, plynoměru, kalorimetru nebo fotovoltaiky. Stránka spočítá spotřebu po měsících, porovná roky, odhadne náklady podle vašeho ceníku a ohlídá zálohy i konec ověření měřidel. Data zůstávají jen ve vašem prohlížeči.</p>
      <div class="tlacitka">
        <button class="btn primary" data-prikaz="objNovy">✚ Založit objekt a měřidla</button>
        <button class="btn" data-prikaz="ukazka">🧪 Vyzkoušet na ukázkových datech</button>
        <button class="btn" data-prikaz="impJson">📂 Načíst zálohu JSON</button>
      </div>
    </div>`;
  }
  function vykresliPrehled() {
    const el = $('v-prehled');
    if (!data.objekty.length) { el.innerHTML = prazdnyUvod(); return; }
    const o = obj(), mer = meridlaObj(false), d0 = J.dnes();
    if (!mer.length) {
      el.innerHTML = `<h2>📊 ${esc(o.nazev)}</h2><div class="karta prazdne"><div class="ikona">🔧</div><h3>Objekt zatím nemá měřidla</h3>
        <p>Přidejte měřidla, která chcete sledovat – elektroměr (jednotarif nebo VT + NT), vodoměr studené a teplé vody, plynoměr, teplo, výrobu a přetok FVE nebo vlastní měřidlo s libovolnou jednotkou.</p>
        <div class="tlacitka"><button class="btn primary" data-prikaz="meridloNove">✚ Přidat měřidlo</button></div></div>`;
      return;
    }
    const [rok] = J.rokMesic(d0);
    // upozornění
    const upoz = [];
    mer.forEach(m => {
      const c = J.cejchStav(m, d0, nast().cejchDni);
      if (c && c.stav === 'propadly') upoz.push(['chyba', `${J.typ(m).ikona} ${esc(m.nazev)}: ověření (cejch) skončilo ${fmtDatum(m.cejchDo)}.`, `upravMeridlo:${m.id}`, 'Upravit']);
      else if (c && c.stav === 'brzy') upoz.push(['', `${J.typ(m).ikona} ${esc(m.nazev)}: ověření (cejch) končí ${fmtDatum(m.cejchDo)} – za ${c.zbyva} dní.`, `upravMeridlo:${m.id}`, 'Upravit']);
      const p = posledniOdecet(m);
      if (!p) upoz.push(['info', `${J.typ(m).ikona} ${esc(m.nazev)}: zatím bez odečtu.`, `novyMer:${m.id}`, 'Zadat']);
      else if (d0 - J.den(p.datum) > nast().odecetDni) upoz.push(['', `${J.typ(m).ikona} ${esc(m.nazev)}: poslední odečet před ${d0 - J.den(p.datum)} dny (${fmtDatum(p.datum)}).`, `novyMer:${m.id}`, 'Zadat']);
    });
    const maCeny = data.ceniky.some(c => c.objektId === o.id);
    if (maCeny) {
      const bez = J.komodityObjektu(data, o.id).filter(k => k !== 'fve' && !J.cenikyKomodity(data, o.id, k).length);
      if (bez.length) upoz.push(['info', `Bez ceníku (náklady se nepočítají): ${bez.map(k => esc(J.infoKomodity(data, k).nazev)).join(', ')}.`, 'pohled:naklady', 'Ceníky']);
    }
    data.zalohy.filter(z => z.objektId === o.id && z.vyuctovano == null).forEach(z => {
      const dok = J.den(z.do) + 1;
      if (dok <= d0 && d0 - dok < 120) upoz.push(['info', `Zúčtovací období ${fmtDatum(z.od)} – ${fmtDatum(z.do)} (${esc(nazevKomodity(z.komodita))}) skončilo – po vyúčtování si zapište výsledek a nové zálohy.`, `upravZalohu:${z.id}`, 'Vyúčtování']);
    });

    let h = `<h2>📊 ${esc(o.nazev)} <span class="vpravo"><button class="btn primary" data-prikaz="novy">✚ Nový odečet</button></span></h2>`;
    if (upoz.length) h += `<div class="karta"><h3>🔔 Upozornění</h3><ul class="upozorneni">${upoz.map(([cls, t, akce, popis]) =>
      `<li class="${cls}"><span>${t}</span><button class="btn male" data-prikaz="${esc(akce)}">${popis}</button></li>`).join('')}</ul></div>`;

    // karty měřidel
    h += `<div class="mrizka" style="margin-bottom:14px">${mer.map(m => kpiMeridla(m, d0, rok)).join('')}</div>`;

    // FVE – vlastní spotřeba
    const fve = mer.filter(m => m.typ === 'fve'), pretok = mer.filter(m => m.typ === 'pretok');
    if (fve.length && pretok.length) {
      const zac = J.zacatekMesice(rok, 1);
      const v = fve.reduce((s, m) => s + J.soucetMeridla(data, m, zac, d0 + 1).m, 0);
      const p = pretok.reduce((s, m) => s + J.soucetMeridla(data, m, zac, d0 + 1).m, 0);
      if (v > 0) h += `<div class="karta"><h3>☀️ Fotovoltaika ${rok}</h3><p>Výroba ${fmt(v)} kWh · přetok do sítě ${fmt(p)} kWh · <b>vlastní spotřeba ${fmt(v - p)} kWh (${fmt((v - p) / v * 100)} %)</b></p>
        <p class="pozn">Počítá se do posledního odečtu výroby i přetoku.</p></div>`;
    }

    // náklady a zálohy
    if (maCeny) {
      const zac = J.zacatekMesice(rok, 1), kon = J.zacatekMesice(rok + 1, 1);
      const kDnesku = J.naklady(data, o.id, zac, d0 + 1, { doDne: d0 + 1 });
      const celyRok = J.naklady(data, o.id, zac, kon, { doDne: kon });
      const loni = J.naklady(data, o.id, J.zacatekMesice(rok - 1, 1), zac);
      h += `<div class="mrizka-2"><div class="karta"><h3>💰 Náklady ${rok} <span class="vpravo"><button class="btn male" data-prikaz="pohled:naklady">Podrobnosti</button></span></h3>
        <div class="mrizka" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
          <div><div class="pozn">K dnešku</div><div style="font-size:1.35rem;font-weight:700">${fmtKc(kDnesku.celkem)}</div><div class="pozn">${kDnesku.odhad ? 'z toho odhadem ' + fmtKc(kDnesku.odhad) : 'podle odečtů'}</div></div>
          <div><div class="pozn">Odhad za celý rok</div><div style="font-size:1.35rem;font-weight:700">${fmtKc(celyRok.celkem)}</div><div class="pozn">${loni.celkem ? 'loni ' + fmtKc(loni.celkem) + ' ' + zmenaHtml(celyRok.celkem, loni.celkem) : 's DPH'}</div></div>
        </div></div>${prehledZaloh(o, d0)}</div>`;
    } else {
      h += `<div class="karta"><h3>💰 Náklady</h3><p class="pozn">Zadejte ceník (cena za jednotku, stálé platby, DPH) a stránka odhadne náklady po měsících, porovná je se zálohami a navrhne jejich výši.</p>
        <p style="margin-top:8px"><button class="btn" data-prikaz="cenikNovy">✚ Zadat ceník</button></p></div>`;
    }

    // tabulka posledních 12 měsíců
    // tabulka končí aktuálním měsícem, nebo měsícem posledního odečtu, je-li starší
    const posl = Math.max(...mer.map(m => { const p = posledniOdecet(m); return p ? J.den(p.datum) - 1 : -Infinity; }));
    const doYm = isFinite(posl) && posl < J.zacatekMesice(...J.rokMesic(d0)) ? J.mesicDne(posl) : J.mesicDne(d0), odYm = J.posunMesic(doYm, -11);
    const ymy = []; for (let ym = odYm; ym <= doYm; ym = J.posunMesic(ym, 1)) ymy.push(ym);
    h += `<div class="karta"><h3>📅 Spotřeba za posledních 12 měsíců</h3><div class="tab-obal"><table class="tab"><thead><tr><th>Měřidlo</th>${ymy.map(ym => `<th class="c">${ymNazev(ym, true)}</th>`).join('')}<th class="c">Celkem</th></tr></thead><tbody>`;
    mer.forEach(m => {
      const mes = J.mesiceMeridla(data, m).celkem;
      let s = 0, ma = false;
      h += `<tr><td style="white-space:nowrap"><span class="barva-k" style="--k:${kVar(J.komodita(m))}"></span>${esc(m.nazev)} <span class="ztlum">${esc(J.jednotka(m))}</span></td>${ymy.map(ym => {
        const z = mes[ym];
        if (!z || !z.dny) return '<td class="c ztlum">—</td>';
        s += z.m; ma = true;
        const cast = z.dny < z.dnu;
        return `<td class="c${cast ? ' odhad' : ''}"${cast ? ` title="pokryto ${z.dny} z ${z.dnu} dnů"` : ''}>${fmt(z.m, J.desetinna(m) > 1 ? 1 : 0)}</td>`;
      }).join('')}<td class="c"><b>${ma ? fmt(s, J.desetinna(m) > 1 ? 1 : 0) : '—'}</b></td></tr>`;
    });
    h += `</tbody></table></div><p class="pozn" style="margin-top:6px">Spotřeba je rozpočítaná do měsíců podle dnů mezi odečty. <span class="odhad">Kurzívou</span> měsíce jen zčásti pokryté odečty.</p></div>`;
    el.innerHTML = h;
  }
  function kpiMeridla(m, d0, rok) {
    const p = posledniOdecet(m), j = J.jednotka(m), pr = J.prognoza(data, m, d0);
    const c = J.cejchStav(m, d0, nast().cejchDni);
    const stavTxt = p ? (m.typ === 'el2' ? `VT ${fmt(p.stav, des(m))} · NT ${fmt(p.stavNT, des(m))}` : fmt(p.stav, des(m))) : '—';
    const prijem = !!J.typ(m).prijem;
    let det = '';
    if (p) det += `Stav ${stavTxt} ${esc(j)} · ${fmtDatum(p.datum)} (${stariText(J.dnes() - J.den(p.datum))})<br>`;
    if (pr) {
      det += `Průměr ${fmt(pr.denne, desDen(m))} ${esc(j)}/den · odhad za rok ${fmt(pr.odhadRok, 0)} ${esc(j)}<br>`;
      if (pr.loniStejne != null) det += `<span>Loni ve stejném období ${fmt(pr.loniStejne, 0)} ${esc(j)}</span> ` + zmenaHtml(pr.letos, pr.loniStejne, prijem);
      else if (pr.loni != null) det += `Loni celkem ${fmt(pr.loni, 0)} ${esc(j)}`;
    } else if (p) det += 'Pro výpočet spotřeby jsou potřeba aspoň dva odečty.';
    // bez letošních dat ukázat rok posledního odečtu (jinak by svítila nula)
    let popisHodn = 'Letos do posledního odečtu', hodn = pr ? pr.letos : null;
    if (pr && !pr.letosDny) {
      const [ry] = J.rokMesic(pr.posledni - 1);
      hodn = J.soucetMeridla(data, m, J.zacatekMesice(ry, 1), Math.min(J.zacatekMesice(ry + 1, 1), pr.posledni)).m;
      popisHodn = `Rok ${ry} do posledního odečtu`;
    }
    const cejch = c && c.stav !== 'ok' ? ` <span class="stitek ${c.stav === 'propadly' ? 'chyba' : 'var'}">cejch ${fmtDatum(m.cejchDo)}</span>` : '';
    return `<button class="kpi" data-prikaz="grafMer:${esc(m.id)}" style="--k:${kVar(J.komodita(m))}" title="Zobrazit grafy měřidla">
      <span class="hl">${J.typ(m).ikona} ${esc(m.nazev)}${cejch}<span class="ztlum">${esc(J.typ(m).kratce)}</span></span>
      <span class="pozn">${popisHodn}</span>
      <span class="hodn">${hodn != null ? fmt(hodn, hodn < 100 ? 1 : 0) : '—'}<small>${esc(j)}</small></span>
      <span class="det">${det}</span></button>`;
  }
  function stariText(n) { return n <= 0 ? 'dnes' : n === 1 ? 'včera' : `před ${n} dny`; }
  function nazevKomodity(k) { return k === 'vse' ? 'všechny komodity' : J.infoKomodity(data, k).nazev; }
  function prehledZaloh(o, d0) {
    const akt = data.zalohy.filter(z => z.objektId === o.id && J.den(z.od) <= d0 && J.den(z.do) >= d0);
    if (!akt.length) return `<div class="karta"><h3>🧾 Zálohy</h3><p class="pozn">Zadejte zúčtovací období a výši záloh – stránka průběžně odhadne přeplatek nebo nedoplatek.</p>
      <p style="margin-top:8px"><button class="btn" data-prikaz="zalohaNova">✚ Zadat zálohy</button></p></div>`;
    return `<div class="karta"><h3>🧾 Zálohy – průběžný stav</h3>${akt.map(z => {
      const s = J.stavZalohy(data, z, d0);
      return `<div style="margin-bottom:8px"><b>${esc(nazevKomodity(z.komodita))}</b> <span class="ztlum">${fmtDatum(z.od)} – ${fmtDatum(z.do)}</span>
        <div class="prubeh" title="uplynulo ${fmt(s.pomer * 100)} % období"><div style="width:${(s.pomer * 100).toFixed(1)}%"></div></div>
        <div class="pozn">K dnešku: ${saldoHtml(s.saldoKDnesku)} · na konci období: ${saldoHtml(s.saldoKonec)}</div></div>`;
    }).join('')}</div>`;
  }
  const saldoHtml = x => !isFinite(x) ? '—' : x >= 0 ? `<b class="plus">přeplatek ${fmtKc(x)}</b>` : `<b class="minus">nedoplatek ${fmtKc(-x)}</b>`;

  /* ════════════════ ODEČTY ════════════════ */
  const TEXTY_VAROVANI = {
    pokles: v => `Stav je nižší než minule (${fmt(v.rozdil, 2)}). Nebylo vyměněno měřidlo? Zaškrtněte „Výměna“.`,
    pokles_stare: () => 'Konečný stav starého měřidla je nižší než minulý odečet.',
    pod_startem: () => 'Stav nového měřidla je nižší než jeho počáteční stav.',
    vysoka: v => `Nezvykle vysoká spotřeba: ${fmt(v.denne, 2)} za den, to je ${fmt(v.nasobek, 1)}× medián.`,
    vyssi_nez_dalsi: v => `Stav je vyšší než pozdější odečet (${fmtDatum(v.datum)}: ${fmt(v.dalsi, 2)}).`,
    budoucnost: () => 'Datum odečtu je v budoucnosti.',
  };
  const textVarovani = v => (v.reg === 'nt' ? 'NT: ' : '') + (TEXTY_VAROVANI[v.kod] ? TEXTY_VAROVANI[v.kod](v) : v.kod);

  function vykresliOdecty() {
    const mer = meridlaObj();
    const selM = $('fOdMer'), selR = $('fOdRok');
    selM.innerHTML = '<option value="">všechna měřidla</option>' + mer.map(m => `<option value="${esc(m.id)}">${J.typ(m).ikona} ${esc(m.nazev)}${m.archiv ? ' (archiv)' : ''}</option>`).join('');
    if (mer.some(m => m.id === nast().odMer)) selM.value = nast().odMer; else selM.value = '';
    const ids = new Set(selM.value ? [selM.value] : mer.map(m => m.id));
    const vsechny = data.odecty.filter(o => ids.has(o.meridloId));
    const roky = [...new Set(vsechny.map(o => o.datum.slice(0, 4)))].sort().reverse();
    selR.innerHTML = '<option value="">všechny</option>' + roky.map(r => `<option>${r}</option>`).join('');
    if (roky.includes(nast().odRok)) selR.value = nast().odRok; else selR.value = '';
    const el = $('tabOdecty');
    if (!obj() || !mer.length) {
      el.innerHTML = `<div class="prazdne"><div class="ikona">📋</div><h3>Zatím žádná měřidla</h3><p>Nejdřív založte objekt a jeho měřidla.</p>
        <div class="tlacitka"><button class="btn primary" data-prikaz="${obj() ? 'meridloNove' : 'objNovy'}">✚ ${obj() ? 'Přidat měřidlo' : 'Založit objekt'}</button><button class="btn" data-prikaz="ukazka">🧪 Ukázková data</button></div></div>`;
      $('fOdInfo').textContent = '';
      return;
    }
    const seznam = vsechny.filter(o => !selR.value || o.datum.startsWith(selR.value));
    $('fOdInfo').textContent = seznam.length ? `${seznam.length} odečtů` : '';
    if (!seznam.length) {
      el.innerHTML = `<div class="prazdne"><div class="ikona">📋</div><h3>Žádné odečty</h3><p>Zadejte první odečet – stav z displeje měřidel k dnešnímu datu. Spotřeba se počítá od druhého odečtu.</p>
        <div class="tlacitka"><button class="btn primary" data-prikaz="novy">✚ Nový odečet</button><button class="btn" data-prikaz="impCsv">📥 Import z CSV</button></div></div>`;
      return;
    }
    // spotřeba od předchozího odečtu po měřidlech a registrech
    const inf = {};
    mer.forEach(m => {
      const iv = J.intervalyMeridla(data, m);
      Object.keys(iv).forEach(reg => iv[reg].forEach(i => {
        const z = inf[i.idDo] || (inf[i.idDo] = { reg: {}, dny: i.do - i.od });
        z.reg[reg] = i.mnozstvi;
      }));
    });
    const poradi = new Map(mer.map((m, i) => [m.id, i]));
    const radky = seznam.slice().sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : poradi.get(a.meridloId) - poradi.get(b.meridloId));
    let h = `<table class="tab"><thead><tr><th>Datum</th><th>Měřidlo</th><th class="c">Stav</th><th class="c">Spotřeba</th><th class="c">Dní</th><th class="c">Za den</th><th>Zdroj</th><th>Poznámka</th><th></th></tr></thead><tbody>`;
    radky.forEach(o => {
      const m = merById(o.meridloId), d = des(m), j = J.jednotka(m), z = inf[o.id];
      const el2 = m.typ === 'el2';
      const stav = el2 ? `VT ${fmt(o.stav, d)}<br>NT ${fmt(o.stavNT, d)}` : fmt(o.stav, d);
      let spot = '—', zaDen = '—', dny = '—';
      if (z) {
        const hod = Object.values(z.reg);
        const celkem = hod.some(x => x == null) ? null : hod.reduce((s, x) => s + x, 0);
        spot = celkem == null ? '<span class="ztlum" title="konečný stav starého měřidla není znám">?</span>'
          : `<span class="${celkem < 0 ? 'minus' : ''}">${fmt(celkem, d)}</span>` + (el2 && z.reg.nt != null ? `<br><span class="pozn">VT ${fmt(z.reg.v, d)} / NT ${fmt(z.reg.nt, d)}</span>` : '');
        dny = z.dny;
        if (celkem != null) zaDen = fmt(celkem / z.dny, desDen(m));
      }
      const var_ = J.zkontroluj(data, m, o, nast()).filter(v => v.kod !== 'budoucnost');
      const vymTitul = o.vymena ? tr('Výměna měřidla: staré skončilo na {a}, nové začalo na {b}', { a: o.vymena.konec == null ? '?' : fmt(o.vymena.konec, d), b: fmt(o.vymena.start, d) }) +
        (o.vymena.stareCislo ? ' ' + tr('(staré č. {c})', { c: o.vymena.stareCislo }) : '') : '';
      const vym = o.vymena ? ` <span class="stitek" title="${esc(vymTitul)}">🔄 výměna</span>` : '';
      const varH = var_.length ? ` <span class="stitek var" title="${esc(var_.map(textVarovani).join(' '))}">⚠ kontrola</span>` : '';
      const zdroj = o.zdroj === 'vlastni' ? '<span class="ztlum">vlastní</span>' : `<span class="stitek">${o.zdroj === 'dodavatel' ? 'dodavatel' : 'odhad'}</span>`;
      h += `<tr><td style="white-space:nowrap">${fmtDatum(o.datum)}</td>
        <td style="white-space:nowrap"><span class="barva-k" style="--k:${kVar(J.komodita(m))}"></span>${esc(m.nazev)}${vym}${varH}</td>
        <td class="c">${stav} <span class="ztlum">${esc(j)}</span></td><td class="c">${spot}</td><td class="c">${dny}</td><td class="c">${zaDen}</td>
        <td>${zdroj}</td><td data-i18n="ne" style="max-width:240px">${esc(o.poznamka)}</td>
        <td class="akce">${o.foto ? `<button class="btn male" data-prikaz="foto:${esc(o.foto)}" title="Fotka měřidla" aria-label="Fotka měřidla">📷</button>` : ''}<button class="btn male" data-prikaz="upravOdecet:${esc(o.id)}" title="Upravit" aria-label="Upravit">✎</button><button class="btn male" data-prikaz="smazOdecet:${esc(o.id)}" title="Smazat" aria-label="Smazat">🗑</button></td></tr>`;
    });
    el.innerHTML = h + '</tbody></table>';
  }
  $('fOdMer').addEventListener('change', e => { nast().odMer = e.target.value; ulozTiche(); vykresliOdecty(); });
  $('fOdRok').addEventListener('change', e => { nast().odRok = e.target.value; ulozTiche(); vykresliOdecty(); });

  async function smazOdecet(id) {
    const o = odecetById(id); if (!o) return;
    const m = merById(o.meridloId);
    if (!await dlg().potvrd(`Smazat odečet ${m ? m.nazev : ''} ze dne ${fmtDatum(o.datum)}?` + (o.foto ? '\nSmaže se i jeho fotka.' : ''), { ok: 'Smazat' })) return;
    data.odecty = data.odecty.filter(x => x !== o);
    smazFoto(o.foto);
    uloz(); vse();
    dlg().info('Odečet smazán.');
  }
  async function ukazFoto(id) {
    const b = await nactiFoto(id);
    if (!b) return dlg().chyba('Fotka se nenašla (mohla být smazána s daty prohlížeče).');
    const img = $('fObr');
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    img.dataset.url = URL.createObjectURL(b); img.src = img.dataset.url;
    $('dlgFoto').showModal();
  }

  /* ---------- dialog odečtu ---------- */
  let fs = null;          // stav formuláře: { rezim, upravaId, vazby: {mId: odecetId}, fotky: {mId: {blob, url} | {smazat}} }
  let fotoCil = null;
  function otevriOdecet(volby) {
    if (!obj()) { dlg().info('Nejdřív založte objekt (např. Byt) a jeho měřidla.'); return novyObjekt(); }
    let mer, datum;
    if (volby.upravit) {
      const o = odecetById(volby.upravit); if (!o) return;
      mer = [merById(o.meridloId)]; datum = o.datum;
      fs = { rezim: 'uprava', upravaId: o.id, vazby: { [o.meridloId]: o.id }, fotky: {} };
      $('oTitul').textContent = `Upravit odečet – ${mer[0].nazev}`;
      $('oZdroj').value = o.zdroj;
    } else {
      mer = meridlaObj(false);
      if (volby.meridlo) mer = mer.filter(m => m.id === volby.meridlo).concat(mer.filter(m => m.id !== volby.meridlo));
      if (!mer.length) { dlg().info('Objekt zatím nemá měřidla – nejdřív nějaké přidejte.'); return otevriMeridlo(null); }
      datum = volby.datum || dnesIso();
      fs = { rezim: 'novy', vazby: {}, fotky: {} };
      $('oTitul').textContent = `Nový odečet – ${obj().nazev}`;
      $('oZdroj').value = 'vlastni';
    }
    $('oDatum').value = datum;
    $('oMeridla').innerHTML = mer.map(kartaOdectu).join('');
    $('oMeridla').querySelectorAll('.om').forEach(k => {
      k.addEventListener('input', () => { k.dataset.upraveno = '1'; aktualizujKartu(k); });
      k.addEventListener('change', e => { if (e.target.matches('[data-pole="vym"]')) prepniVymenu(k); });
    });
    nactiProDatum(true);
    $('dlgOdecet').showModal();
    const prvni = $('oMeridla').querySelector('[data-pole="stav"]'); if (prvni) prvni.focus();
  }
  function kartaOdectu(m) {
    const j = esc(J.jednotka(m)), el2 = m.typ === 'el2';
    const pole = (nazev, klic, popis) => `<label class="pole"><span>${popis}</span><input class="vstup" data-pole="${klic}" inputmode="decimal" autocomplete="off"></label>`;
    return `<div class="om" data-m="${esc(m.id)}" style="--k:${kVar(J.komodita(m))}">
      <div class="hl">${J.typ(m).ikona} ${esc(m.nazev)} <span class="ztlum">${j}${m.cislo ? ' · ' + esc(m.cislo) : ''}</span></div>
      <div class="tip" data-rada></div>
      ${el2 ? `<div class="dvoj">${pole('VT', 'stav', 'Stav VT')}${pole('NT', 'nt', 'Stav NT')}</div>` : pole('', 'stav', 'Stav ' + (j || 'měřidla'))}
      <label class="zaskrt"><input type="checkbox" data-pole="vym"> 🔄 Výměna měřidla</label>
      <div class="vymena" data-vymena hidden>
        ${pole('', 'konec', 'Konečný stav starého' + (el2 ? ' VT' : ''))}${pole('', 'start', 'Počáteční stav nového' + (el2 ? ' VT' : ''))}
        ${el2 ? pole('', 'konecNT', 'Konečný stav starého NT') + pole('', 'startNT', 'Počáteční stav nového NT') : ''}
      </div>
      <div class="delta" data-delta aria-live="polite"></div>
      <div class="foto-radek"><button type="button" class="btn male" data-foto>📷 Fotka</button><img class="nahled" alt="Náhled fotky" hidden><button type="button" class="btn male" data-foto-smaz hidden title="Odebrat fotku" aria-label="Odebrat fotku">✕</button></div>
      <input class="vstup" data-pole="pozn" placeholder="poznámka (volitelná)" maxlength="200" aria-label="Poznámka – ${esc(m.nazev)}">
    </div>`;
  }
  const poleKarty = (k, klic) => k.querySelector(`[data-pole="${klic}"]`);
  const hodnota = (k, klic) => { const p = poleKarty(k, klic); return p ? J.cislo(p.value) : null; };
  const nastavPole = (k, klic, v) => { const p = poleKarty(k, klic); if (p) p.value = v == null ? '' : String(v).replace('.', LOC() === 'cs-CZ' ? ',' : '.'); };
  function prepniVymenu(k) {
    const on = poleKarty(k, 'vym').checked;
    k.querySelector('[data-vymena]').hidden = !on;
    if (on) {
      const m = merById(k.dataset.m), datum = $('oDatum').value;
      const nap = J.napoveda(data, m, datum, 'v');
      if (!poleKarty(k, 'konec').value && nap.pred) nastavPole(k, 'konec', nap.pred.stav);
      if (!poleKarty(k, 'start').value) nastavPole(k, 'start', 0);
      if (m.typ === 'el2') {
        const n2 = J.napoveda(data, m, datum, 'nt');
        if (!poleKarty(k, 'konecNT').value && n2.pred) nastavPole(k, 'konecNT', n2.pred.stav);
        if (!poleKarty(k, 'startNT').value) nastavPole(k, 'startNT', 0);
      }
    }
    aktualizujKartu(k);
  }
  /* Při změně data: navázat existující odečty k tomuto dni (úprava), jinak vyčistit předvyplněné */
  function nactiProDatum(prvni) {
    const datum = J.ctiDatum($('oDatum').value);
    $('oMeridla').querySelectorAll('.om').forEach(k => {
      const mId = k.dataset.m;
      if (fs.rezim === 'uprava') {
        if (prvni) vyplnKartu(k, odecetById(fs.vazby[mId]));
      } else {
        const o = datum ? data.odecty.find(x => x.meridloId === mId && x.datum === datum) : null;
        if (o) { fs.vazby[mId] = o.id; vyplnKartu(k, o); k.dataset.upraveno = ''; }
        else {
          delete fs.vazby[mId];
          if (k.dataset.predvyplneno === '1' && k.dataset.upraveno !== '1') vyplnKartu(k, null);
        }
      }
      aktualizujKartu(k);
    });
    const n = Object.keys(fs.vazby).length;
    $('oInfo').innerHTML = fs.rezim === 'uprava' ? 'Úprava odečtu. Změnou data se odečet přesune.'
      : n ? `K tomuto datu už ${n === 1 ? 'je uložený 1 odečet' : 'jsou uložené odečty'} (${n}) – hodnoty jsou předvyplněné a uložením se přepíšou.`
      : 'Zadávejte <b>stav z displeje</b> měřidla (ne spotřebu). Prázdné pole = měřidlo se tentokrát neodečítá.';
  }
  function vyplnKartu(k, o) {
    ['stav', 'nt', 'konec', 'start', 'konecNT', 'startNT', 'pozn'].forEach(p => nastavPole(k, p, ''));
    poleKarty(k, 'vym').checked = !!(o && o.vymena);
    k.querySelector('[data-vymena]').hidden = !(o && o.vymena);
    k.dataset.predvyplneno = o ? '1' : '';
    delete fs.fotky[k.dataset.m];
    nastavNahled(k, null);
    if (!o) return;
    nastavPole(k, 'stav', o.stav); nastavPole(k, 'nt', o.stavNT);
    poleKarty(k, 'pozn').value = o.poznamka || '';
    if (o.vymena) {
      nastavPole(k, 'konec', o.vymena.konec); nastavPole(k, 'start', o.vymena.start);
      nastavPole(k, 'konecNT', o.vymena.konecNT); nastavPole(k, 'startNT', o.vymena.startNT);
    }
    if (o.foto) nactiFoto(o.foto).then(b => { if (b && fs && !fs.fotky[k.dataset.m]) nastavNahled(k, URL.createObjectURL(b)); });
  }
  function nastavNahled(k, url) {
    const img = k.querySelector('.nahled'), x = k.querySelector('[data-foto-smaz]');
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    img.dataset.url = url || '';
    img.hidden = !url; x.hidden = !url;
    if (url) img.src = url; else img.removeAttribute('src');
  }
  function zaznamZKarty(k) {
    const m = merById(k.dataset.m);
    const z = { id: fs.vazby[m.id] || null, meridloId: m.id, datum: J.ctiDatum($('oDatum').value), stav: hodnota(k, 'stav'), stavNT: m.typ === 'el2' ? hodnota(k, 'nt') : null };
    if (poleKarty(k, 'vym').checked) {
      z.vymena = { konec: hodnota(k, 'konec'), start: hodnota(k, 'start') || 0 };
      if (m.typ === 'el2') { z.vymena.konecNT = hodnota(k, 'konecNT'); z.vymena.startNT = hodnota(k, 'startNT') || 0; }
    }
    return z;
  }
  function aktualizujKartu(k) {
    const m = merById(k.dataset.m), datum = J.ctiDatum($('oDatum').value), d = des(m), j = esc(J.jednotka(m));
    const tip = k.querySelector('[data-rada]'), delta = k.querySelector('[data-delta]');
    if (!datum) { tip.textContent = ''; delta.textContent = ''; return; }
    const regs = J.registry(m);
    const casti = regs.map(reg => {
      const n = J.napoveda(data, m, datum, reg);
      const pre = regs.length > 1 ? `<b>${reg === 'nt' ? 'NT' : 'VT'}</b> ` : '';
      if (!n.pred) return pre + '<span>bez předchozího odečtu</span>';
      return pre + `<span>předchozí ${fmtDatum(n.pred.datum)}:</span> <b>${fmt(n.pred.stav, d)}</b>` +
        (n.odhad != null ? ` · odhad ≈ <button type="button" data-odhad="${reg}" data-hodnota="${J.zaokr(n.odhad, d)}" title="Vložit odhad do pole">${fmt(n.odhad, d)}</button>` : '');
    });
    tip.innerHTML = casti.join('<br>');
    const z = zaznamZKarty(k);
    if (z.stav == null && z.stavNT == null) { delta.innerHTML = ''; k.classList.remove('varuje'); return; }
    const casD = [];
    regs.forEach(reg => {
      const st = reg === 'nt' ? z.stavNT : z.stav;
      if (st == null) return;
      const n = J.napoveda(data, m, datum, reg);
      if (!n.pred) return;
      const v = z.vymena ? (reg === 'nt' ? { konec: z.vymena.konecNT, start: z.vymena.startNT } : { konec: z.vymena.konec, start: z.vymena.start }) : null;
      const q = J.spotrebaMezi({ stav: n.pred.stav }, { stav: st, vymena: v });
      const dny = J.den(datum) - J.den(n.pred.datum);
      const pre = regs.length > 1 ? `<b>${reg === 'nt' ? 'NT' : 'VT'}</b> ` : '';
      casD.push(q == null ? pre + '<span>doplňte konečný stav starého měřidla</span>' : pre + `<span>spotřeba</span> <b class="${q < 0 ? 'minus' : 'plus'}">${q >= 0 ? '+' : ''}${fmt(q, d)} ${j}</b>${dny > 0 ? ` za ${dny} dní (${fmt(q / dny, desDen(m))}/den)` : ''}`);
    });
    const var_ = J.zkontroluj(data, m, z, nast());
    k.classList.toggle('varuje', var_.length > 0);
    delta.innerHTML = casD.join('<br>') + var_.map(v => `<div class="varuj">⚠ ${esc(textVarovani(v))}</div>`).join('');
  }
  $('oDatum').addEventListener('change', () => nactiProDatum(false));
  $('oMeridla').addEventListener('click', async e => {
    const odh = e.target.closest('[data-odhad]');
    if (odh) {
      const k = odh.closest('.om');
      nastavPole(k, odh.dataset.odhad === 'nt' ? 'nt' : 'stav', odh.dataset.hodnota);
      $('oZdroj').value = 'odhad';
      k.dataset.upraveno = '1'; aktualizujKartu(k); return;
    }
    const k = e.target.closest('.om'); if (!k) return;
    if (e.target.closest('[data-foto]')) { fotoCil = k.dataset.m; $('souborFoto').value = ''; $('souborFoto').click(); }
    else if (e.target.closest('[data-foto-smaz]')) { fs.fotky[k.dataset.m] = { smazat: true }; nastavNahled(k, null); }
    else if (e.target.closest('.nahled')) {
      const img = e.target.closest('.nahled');
      $('fObr').src = img.src; $('dlgFoto').showModal();
    }
  });
  $('souborFoto').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f || !fotoCil || !fs) return;
    const k = $('oMeridla').querySelector(`.om[data-m="${CSS.escape(fotoCil)}"]`); if (!k) return;
    try {
      const blob = await F.zmensi(f, 1280);
      const url = URL.createObjectURL(blob);
      fs.fotky[fotoCil] = { blob };
      nastavNahled(k, url);
    } catch (err) { dlg().chyba('Fotku se nepodařilo načíst: ' + (err && err.message || err)); }
  });
  $('formOdecet').addEventListener('submit', async e => {
    e.preventDefault();
    const datum = J.ctiDatum($('oDatum').value);
    if (!datum) return dlg().chyba('Zadejte platné datum.');
    const zdroj = $('oZdroj').value;
    const zmeny = [], varovani = [];
    $('oMeridla').querySelectorAll('.om').forEach(k => {
      const m = merById(k.dataset.m);
      const z = zaznamZKarty(k);
      z.poznamka = poleKarty(k, 'pozn').value.trim();
      const foto = fs.fotky[m.id];
      if (z.stav == null && z.stavNT == null) {
        if (foto && foto.blob) varovani.push(`${m.nazev}: fotka bez stavu se neuloží.`);
        return;
      }
      if (z.vymena && z.vymena.konec == null) varovani.push(`${m.nazev}: neznámý konečný stav starého měřidla – spotřebu za toto období nepůjde spočítat.`);
      J.zkontroluj(data, m, z, nast()).forEach(v => varovani.push(`${m.nazev}: ${textVarovani(v)}`));
      const jine = data.odecty.find(o => o.meridloId === m.id && o.datum === datum && o.id !== z.id);
      if (jine && fs.rezim === 'uprava') varovani.push(`${m.nazev}: k ${fmtDatum(datum)} už je jiný odečet – bude nahrazen.`);
      zmeny.push({ m, z, foto, jine });
    });
    if (!zmeny.length) return dlg().chyba('Zadejte stav aspoň jednoho měřidla.');
    if (varovani.length && !await dlg().potvrd('Zkontrolujte prosím:\n• ' + varovani.join('\n• ') + '\n\nUložit přesto?', { ok: 'Uložit přesto', zrus: 'Opravit' })) return;
    for (const { m, z, foto, jine } of zmeny) {
      if (jine) { data.odecty = data.odecty.filter(o => o !== jine); if (fs.rezim === 'uprava') smazFoto(jine.foto); }
      let o = z.id ? odecetById(z.id) : null;
      if (!o) { o = { id: J.noveId('o'), meridloId: m.id }; data.odecty.push(o); if (jine && jine.foto && fs.rezim !== 'uprava') o.foto = jine.foto; }
      o.datum = datum; o.stav = z.stav; o.zdroj = zdroj; o.poznamka = z.poznamka; o.upraveno = Date.now();
      if (z.stavNT != null) o.stavNT = z.stavNT; else delete o.stavNT;
      if (z.vymena) o.vymena = Object.assign({}, o.vymena && o.vymena.stareCislo ? { stareCislo: o.vymena.stareCislo } : {}, z.vymena); else delete o.vymena;
      if (foto && foto.blob) {
        try { const id = await ulozFoto(foto.blob); smazFoto(o.foto); o.foto = id; }
        catch (err) { dlg().chyba('Fotku se nepodařilo uložit: ' + (err && err.message || err)); }
      } else if (foto && foto.smazat) { smazFoto(o.foto); delete o.foto; }
    }
    J.serad(data);
    uloz();
    $('dlgOdecet').close();
    fs = null;
    vse();
    dlg().info(`Uloženo odečtů: ${zmeny.length} (${fmtDatum(datum)}).`);
  });
  $('dlgOdecet').addEventListener('close', () => {
    $('oMeridla').querySelectorAll('.nahled').forEach(i => { if (i.dataset.url) URL.revokeObjectURL(i.dataset.url); });
  });

  /* ---------- výměna měřidla ---------- */
  function otevriVymenu(mId) {
    const mer = meridlaObj(false);
    if (!mer.length) return dlg().info('Objekt nemá žádná aktivní měřidla.');
    $('vMer').innerHTML = mer.map(m => `<option value="${esc(m.id)}">${J.typ(m).ikona} ${esc(m.nazev)}</option>`).join('');
    $('vMer').value = mId && mer.some(m => m.id === mId) ? mId : mer[0].id;
    $('vDatum').value = dnesIso();
    ['vKonec', 'vStav', 'vKonecNT', 'vStavNT', 'vCislo', 'vCejch'].forEach(i => { $(i).value = ''; });
    $('vStart').value = '0'; $('vStartNT').value = '0';
    vymenaInfo();
    $('dlgVymena').showModal();
    $('vKonec').focus();
  }
  function vymenaInfo() {
    const m = merById($('vMer').value); if (!m) return;
    $('vNT').hidden = m.typ !== 'el2';
    const n = J.napoveda(data, m, $('vDatum').value || dnesIso(), 'v');
    const odh = n.odhad != null ? `<span>odhad k datu výměny ≈ ${fmt(n.odhad, des(m))}</span>` : '';
    const cis = `<span>Současné výrobní číslo: ${esc(m.cislo || '—')}</span>`;
    $('vPred').innerHTML = n.pred ? `<span>Poslední odečet ${fmtDatum(n.pred.datum)}:</span> <b>${fmt(n.pred.stav, des(m))}</b> · ${odh}${odh ? ' · ' : ''}${cis}` : 'Měřidlo zatím nemá odečet – výměna se uloží jako první odečet nového měřidla.';
  }
  $('vMer').addEventListener('change', vymenaInfo);
  $('vDatum').addEventListener('change', vymenaInfo);
  $('formVymena').addEventListener('submit', async e => {
    e.preventDefault();
    const m = merById($('vMer').value), datum = J.ctiDatum($('vDatum').value);
    const konec = J.cislo($('vKonec').value), start = J.cislo($('vStart').value) || 0;
    const stav = J.cislo($('vStav').value) != null ? J.cislo($('vStav').value) : start;
    if (!m || !datum) return dlg().chyba('Vyberte měřidlo a datum.');
    if (konec == null) return dlg().chyba('Zadejte konečný stav starého měřidla.');
    const z = { id: null, meridloId: m.id, datum, stav, vymena: { konec, start } };
    if (m.typ === 'el2') {
      const kNT = J.cislo($('vKonecNT').value), sNT = J.cislo($('vStartNT').value) || 0;
      if (kNT == null) return dlg().chyba('Zadejte konečný stav starého měřidla i pro NT.');
      z.stavNT = J.cislo($('vStavNT').value) != null ? J.cislo($('vStavNT').value) : sNT;
      z.vymena.konecNT = kNT; z.vymena.startNT = sNT;
    }
    const existuje = data.odecty.find(o => o.meridloId === m.id && o.datum === datum);
    if (existuje) z.id = existuje.id;
    const var_ = J.zkontroluj(data, m, z, nast());
    if (existuje) var_.unshift({ kod: '_x' });
    if (var_.length && !await dlg().potvrd('Zkontrolujte prosím:\n• ' + var_.map(v => v.kod === '_x' ? `K ${fmtDatum(datum)} už je odečet – výměna ho nahradí.` : textVarovani(v)).join('\n• ') + '\n\nUložit přesto?', { ok: 'Uložit přesto', zrus: 'Opravit' })) return;
    const o = existuje || { id: J.noveId('o'), meridloId: m.id, zdroj: 'vlastni', poznamka: '' };
    if (!existuje) data.odecty.push(o);
    Object.assign(o, { datum, stav: z.stav, upraveno: Date.now() });
    if (z.stavNT != null) o.stavNT = z.stavNT;
    o.vymena = Object.assign({}, z.vymena, m.cislo ? { stareCislo: m.cislo } : {});
    o.poznamka = o.poznamka || 'výměna měřidla' + (m.cislo ? ` (staré č. ${m.cislo})` : '');
    if ($('vCislo').value.trim()) m.cislo = $('vCislo').value.trim();
    if ($('vCejch').value) m.cejchDo = $('vCejch').value;
    J.serad(data); uloz();
    $('dlgVymena').close();
    vse();
    dlg().info(`Výměna měřidla ${m.nazev} uložena.`);
  });

  /* ════════════════ GRAFY ════════════════ */
  function znicGrafy() { Object.keys(grafy).forEach(k => { grafy[k].destroy(); delete grafy[k]; }); }
  function volbyGrafu(velky, extra) {
    const text = cssVar('--text-muted', '#aaa'), mrizka = cssVar('--border', '#444');
    const pismo = velky ? 13 : 11;
    const o = {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: text, boxWidth: 12, font: { size: pismo } } },
        tooltip: { backgroundColor: cssVar('--bg-panel', '#222'), titleColor: cssVar('--text', '#eee'), bodyColor: cssVar('--text', '#eee'), borderColor: mrizka, borderWidth: 1 },
      },
      scales: {
        x: { ticks: { color: text, font: { size: pismo } }, grid: { color: alfa(mrizka, 0.5) } },
        y: { ticks: { color: text, font: { size: pismo } }, grid: { color: alfa(mrizka, 0.5) }, beginAtZero: true },
      },
    };
    if (extra) extra(o);
    return o;
  }
  function graf(id, cfgFn) {
    grafyCfg[id] = cfgFn;
    const c = $('c-' + id); if (!c) return;
    if (grafy[id]) grafy[id].destroy();
    grafy[id] = new Chart(c, cfgFn(false));
  }
  function zvetsiGraf(id) {
    if (!grafyCfg[id]) return;
    if (grafVelky) { grafVelky.destroy(); grafVelky = null; }
    const karta = document.querySelector(`[data-graf="${CSS.escape(id)}"] h3`);
    $('gTitul').textContent = karta ? karta.textContent : '';
    $('dlgGraf').showModal();
    grafVelky = new Chart($('gVelky'), grafyCfg[id](true));
  }
  $('dlgGraf').addEventListener('close', () => { if (grafVelky) { grafVelky.destroy(); grafVelky = null; } });
  const MES = () => Array.from({ length: 12 }, (_, i) => mesicNazev(i + 1, true));

  function kartaGrafu(id, nazev, popis) {
    const vety = popis.filter(Boolean).map(v => '<span>' + v + '</span>').join(' ');
    return `<div class="karta graf-karta" data-graf="${id}" data-prikaz="zoom:${id}" role="button" tabindex="0" title="Zvětšit graf"><h3>${nazev}</h3><p class="pozn" style="margin:-4px 0 8px">${vety}</p><div class="graf"><canvas id="c-${id}"></canvas></div></div>`;
  }
  function vykresliGrafy() {
    znicGrafy();
    const el = $('grafyObsah'), mer = meridlaObj();
    const selM = $('gMer'), selR = $('gRok');
    if (!mer.length) {
      selM.innerHTML = ''; selR.innerHTML = '';
      el.innerHTML = `<div class="karta prazdne"><div class="ikona">📈</div><h3>Zatím není co kreslit</h3><p>Grafy se objeví po zadání aspoň dvou odečtů některého měřidla.</p><div class="tlacitka"><button class="btn" data-prikaz="ukazka">🧪 Vyzkoušet na ukázkových datech</button></div></div>`;
      return;
    }
    selM.innerHTML = mer.map(m => `<option value="${esc(m.id)}">${J.typ(m).ikona} ${esc(m.nazev)}${m.archiv ? ' (archiv)' : ''}</option>`).join('');
    selM.value = mer.some(m => m.id === nast().grafMer) ? nast().grafMer : mer[0].id;
    const m = merById(selM.value), d0 = J.dnes(), [rokDnes] = J.rokMesic(d0);
    const mesReal = J.mesiceMeridla(data, m).celkem;
    const roky = [...new Set(Object.keys(mesReal).map(k => +k.slice(0, 4)))].sort((a, b) => b - a);
    if (!roky.length) {
      selR.innerHTML = '';
      el.innerHTML = `<div class="karta prazdne"><div class="ikona">📈</div><h3>${esc(m.nazev)}: málo odečtů</h3><p>Pro grafy jsou potřeba aspoň dva odečty tohoto měřidla.</p><div class="tlacitka"><button class="btn primary" data-prikaz="novyMer:${esc(m.id)}">✚ Zadat odečet</button></div></div>`;
      return;
    }
    selR.innerHTML = roky.map(r => `<option>${r}</option>`).join('');
    const rok = roky.includes(+nast().grafRok) ? +nast().grafRok : roky[0];
    selR.value = rok;
    const j = J.jednotka(m), k = J.komodita(m), barva = kHex(k), dd = J.desetinna(m) > 1 ? 2 : J.desetinna(m);
    const jeLetos = rok === rokDnes;
    const konecRoku = J.zacatekMesice(rok + 1, 1);
    const mesOdh = jeLetos ? J.mesiceMeridla(data, m, { doDne: konecRoku }).celkem : mesReal;
    const radaRoku = (y, mes) => Array.from({ length: 12 }, (_, i) => { const z = mes[J.ymKlic(y, i + 1)]; return z && z.dny ? J.zaokr(z.m, 4) : null; });
    const maNaklady = data.ceniky.some(c => c.objektId === obj().id);
    const jedn = `<span class="ztlum">(${esc(j)})</span>`;
    const svetle = jeLetos ? 'Světlé sloupce = odhad do konce roku.' : '';
    const sOdhadem = roky.includes(rokDnes) ? 'Letošní rok s odhadem do konce roku.' : '';
    const odPosledniho = jeLetos ? 'Od posledního odečtu odhadem.' : '';
    el.innerHTML = `<div class="mrizka-2">
      ${kartaGrafu('mesicni', `Měsíční spotřeba ${rok} ` + jedn, ['Sloupce = zvolený rok, čáry = předchozí roky.', svetle])}
      ${kartaGrafu('kumul', 'Kumulativně v roce ' + jedn, ['Celkem od 1. ledna – letos vs. předchozí roky.'])}
      ${kartaGrafu('denne', 'Průměr za den mezi odečty ' + `<span class="ztlum">(${esc(j)}/${tr('den')})</span>`, ['Každý bod = jedno období mezi dvěma odečty.'])}
      ${kartaGrafu('rocni', 'Roční součty ' + jedn, ['Procenta = změna proti předchozímu roku.', sOdhadem])}
      ${maNaklady ? kartaGrafu('naklady', `Náklady objektu ${rok} ` + '<span class="ztlum">(Kč s DPH)</span>', ['Podle ceníků, po komoditách.', odPosledniho]) : `<div class="karta"><h3>Náklady</h3><p class="pozn">Graf nákladů se zobrazí po zadání ceníku.</p><p style="margin-top:8px"><button class="btn" data-prikaz="cenikNovy">✚ Zadat ceník</button></p></div>`}
      <div class="karta"><h3>Heatmapa měsíců <span class="ztlum">(${esc(j)})</span></h3><div class="tab-obal" id="heatmapa"></div>
        <div class="heat-leg"><span>nižší</span><span class="grad" style="background:linear-gradient(90deg,color-mix(in srgb,${kVar(k)} 12%,var(--bg-input)),${kVar(k)})"></span><span>vyšší spotřeba</span></div></div>
    </div>`;

    // 1. měsíční se srovnáním let
    graf('mesicni', velky => {
      const ds = [];
      const real = radaRoku(rok, mesReal);
      ds.push({ type: 'bar', label: String(rok), data: real, backgroundColor: alfa(barva, 0.8), borderColor: barva, borderWidth: 1, borderRadius: 3, order: 2, stack: 'r' });
      if (jeLetos) {
        const odh = radaRoku(rok, mesOdh).map((v, i) => { const r = real[i] || 0; return v == null ? null : Math.max(0, J.zaokr(v - r, 4)) || null; });
        ds.push({ type: 'bar', label: tr('odhad {rok}', { rok }), data: odh, backgroundColor: alfa(barva, 0.25), borderColor: alfa(barva, 0.6), borderWidth: 1, borderDash: [4, 3], borderRadius: 3, order: 2, stack: 'r' });
      }
      roky.filter(y => y < rok).slice(0, 3).forEach((y, i) => ds.push({ type: 'line', label: String(y), data: radaRoku(y, mesReal), borderColor: rokHex(i + 1), backgroundColor: rokHex(i + 1), pointRadius: velky ? 4 : 3, borderWidth: 2, tension: 0.25, order: 1, spanGaps: false, stack: 'l' + y }));
      return { type: 'bar', data: { labels: MES(), datasets: ds }, options: volbyGrafu(velky, o => {
        o.scales.x.stacked = true; o.scales.y.stacked = true;
        o.plugins.tooltip.callbacks = { label: c => c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmt(c.parsed.y, dd)} ${j}` };
      }) };
    });
    // 2. kumulativně
    graf('kumul', velky => {
      const kum = (y, mes) => { let s = 0; return Array.from({ length: 12 }, (_, i) => { const z = mes[J.ymKlic(y, i + 1)]; if (!z || !z.dny) return null; s += z.m; return J.zaokr(s, 3); }); };
      const ds = roky.slice(0, 4).map((y, i) => ({ label: String(y), data: kum(y, mesReal), borderColor: i === 0 ? barva : rokHex(i), backgroundColor: i === 0 ? alfa(barva, 0.15) : 'transparent', fill: i === 0, borderWidth: i === 0 ? 2.5 : 1.5, pointRadius: i === 0 ? 3 : 2, tension: 0.2 }));
      if (roky[0] === rokDnes) ds.push({ label: tr('odhad {rok}', { rok: rokDnes }), data: kum(rokDnes, J.mesiceMeridla(data, m, { doDne: J.zacatekMesice(rokDnes + 1, 1) }).celkem), borderColor: alfa(barva, 0.7), borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, fill: false, tension: 0.2 });
      return { type: 'line', data: { labels: MES(), datasets: ds }, options: volbyGrafu(velky, o => {
        o.plugins.tooltip.callbacks = { label: c => c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmt(c.parsed.y, dd)} ${j}` };
      }) };
    });
    // 3. průměr za den mezi odečty
    graf('denne', velky => {
      const iv = J.intervalyMeridla(data, m);
      const regs = Object.keys(iv);
      const body = {};
      regs.forEach(reg => iv[reg].forEach(i => { if (i.mnozstvi == null) return; (body[i.do] || (body[i.do] = {}))[reg] = { s: i.mnozstvi / (i.do - i.od), od: i.od }; }));
      const dny = Object.keys(body).map(Number).sort((a, b) => a - b);
      const ds = regs.length > 1
        ? regs.map((reg, i) => ({ label: reg === 'nt' ? 'NT' : 'VT', data: dny.map(d => body[d][reg] ? J.zaokr(body[d][reg].s, 4) : null), borderColor: i ? rokHex(2) : barva, backgroundColor: i ? rokHex(2) : barva, stepped: 'before', borderWidth: 2, pointRadius: 2 }))
        : [{ label: j + '/' + tr('den'), data: dny.map(d => J.zaokr(body[d].v.s, 4)), borderColor: barva, backgroundColor: alfa(barva, 0.15), fill: true, stepped: 'before', borderWidth: 2, pointRadius: 2 }];
      return { type: 'line', data: { labels: dny.map(fmtDen), datasets: ds }, options: volbyGrafu(velky, o => {
        o.plugins.legend.display = regs.length > 1;
        o.scales.x.ticks.maxRotation = 0; o.scales.x.ticks.autoSkip = true; o.scales.x.ticks.maxTicksLimit = velky ? 16 : 7;
        o.plugins.tooltip.callbacks = {
          title: c => { const d = dny[c[0].dataIndex]; const v = Object.values(body[d])[0]; return `${fmtDen(v.od)} – ${fmtDen(d)}`; },
          label: c => c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmt(c.parsed.y, desDen(m))} ${j}/${tr('den')}`,
        };
      }) };
    });
    // 4. roční součty
    graf('rocni', velky => {
      const rs = roky.slice().reverse();
      const real = rs.map(y => { let s = 0; for (let i = 1; i <= 12; i++) { const z = mesReal[J.ymKlic(y, i)]; if (z) s += z.m; } return J.zaokr(s, 3); });
      const mesLetos = rs.includes(rokDnes) ? J.mesiceMeridla(data, m, { doDne: J.zacatekMesice(rokDnes + 1, 1) }).celkem : null;
      const odh = rs.map((y, i) => { if (y !== rokDnes || !mesLetos) return null; let s = 0; for (let k2 = 1; k2 <= 12; k2++) { const z = mesLetos[J.ymKlic(y, k2)]; if (z) s += z.m; } return J.zaokr(Math.max(0, s - real[i]), 3) || null; });
      const celkem = rs.map((y, i) => real[i] + (odh[i] || 0));
      const pct = { id: 'pct', afterDatasetsDraw(ch) {
        const { ctx } = ch; ctx.save();
        ctx.font = `bold ${velky ? 12 : 10}px sans-serif`; ctx.textAlign = 'center';
        const meta = ch.getDatasetMeta(ch.data.datasets.length - 1), meta0 = ch.getDatasetMeta(0);
        celkem.forEach((v, i) => {
          if (!i || !celkem[i - 1] || !v) return;
          const p = (v - celkem[i - 1]) / celkem[i - 1] * 100;
          const bar = (meta.data[i] && odh[i]) ? meta.data[i] : meta0.data[i];
          if (!bar) return;
          ctx.fillStyle = Math.abs(p) < 3 ? cssVar('--text-muted', '#999') : (p > 0) !== !!J.typ(m).prijem ? cssVar('--danger', '#e55') : cssVar('--ok', '#5b5');
          ctx.fillText(Math.abs(p) < 0.5 ? '±0 %' : `${p > 0 ? '+' : ''}${fmt(p, 0)} %`, bar.x, bar.y - 6);
        });
        ctx.restore();
      } };
      return { type: 'bar', data: { labels: rs.map(String), datasets: [
        { label: tr('skutečnost'), data: real, backgroundColor: rs.map(y => alfa(barva, y === rok ? 0.85 : 0.5)), borderColor: barva, borderWidth: 1, borderRadius: 4, stack: 'r' },
        { label: tr('odhad do konce roku'), data: odh, backgroundColor: alfa(barva, 0.2), borderColor: alfa(barva, 0.6), borderWidth: 1, borderRadius: 4, stack: 'r' },
      ] }, options: volbyGrafu(velky, o => {
        o.layout = { padding: { top: 20 } }; o.scales.x.stacked = true; o.scales.y.stacked = true;
        o.plugins.legend.display = odh.some(x => x);
        o.plugins.tooltip.callbacks = { label: c => c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmt(c.parsed.y, dd)} ${j}` };
      }), plugins: [pct] };
    });
    // 5. náklady po komoditách
    if (maNaklady) graf('naklady', velky => {
      const o = obj();
      const mesice = J.nakladyPoMesicich(data, o.id, J.ymKlic(rok, 1), J.ymKlic(rok, 12), jeLetos ? { doDne: konecRoku } : {});
      const kom = J.komodityObjektu(data, o.id).filter(x => J.cenikyKomodity(data, o.id, x).length);
      const ds = kom.map(x => ({ label: tr(J.infoKomodity(data, x).nazev), data: mesice.map(z => z.komodity[x] ? J.zaokr(z.komodity[x].celkem, 0) : null), backgroundColor: alfa(kHex(x), 0.8), borderColor: kHex(x), borderWidth: 1, stack: 'k' }));
      return { type: 'bar', data: { labels: MES(), datasets: ds }, options: volbyGrafu(velky, op => {
        op.scales.x.stacked = true; op.scales.y.stacked = true; op.scales.y.beginAtZero = true;
        op.plugins.tooltip.callbacks = {
          label: c => c.parsed.y == null ? null : ` ${c.dataset.label}: ${fmtKc(c.parsed.y)}`,
          footer: c => { const z = mesice[c[0].dataIndex]; return `${tr('Celkem')}: ${fmtKc(z.celkem)}${z.odhad ? ' (' + tr('z toho odhad') + ' ' + fmtKc(z.odhad) + ')' : ''}`; },
        };
      }) };
    });
    // 6. heatmapa
    const vsechny = Object.values(mesReal).filter(z => z.dny).map(z => z.m / z.dny * z.dnu);
    const min = Math.min(...vsechny), max = Math.max(...vsechny);
    let h = `<div class="heat" style="grid-template-columns:48px repeat(12,minmax(26px,1fr))"><span></span>${MES().map(x => `<span class="hz">${x}</span>`).join('')}`;
    roky.slice().reverse().forEach(y => {
      h += `<span class="hr">${y}</span>`;
      for (let i = 1; i <= 12; i++) {
        const z = mesReal[J.ymKlic(y, i)];
        if (!z || !z.dny) { h += `<span class="hb nic" data-tip="${esc(ymNazev(J.ymKlic(y, i)))}: ${esc(tr('bez dat'))}" tabindex="-1"></span>`; continue; }
        const plny = z.m / z.dny * z.dnu;
        const t = max > min ? (plny - min) / (max - min) : 0.5;
        const cast = z.dny < z.dnu;
        h += `<span class="hb" tabindex="0" style="background:color-mix(in srgb,${kVar(k)} ${Math.round(12 + t * 88)}%,var(--bg-input));${cast ? 'border:1px dashed var(--text-muted)' : ''}" data-tip="${esc(ymNazev(J.ymKlic(y, i)))}: ${esc(fmt(z.m, dd))} ${esc(j)}${cast ? esc(' (' + tr('pokryto {a} z {b} dnů', { a: z.dny, b: z.dnu }) + ')') : ''}"></span>`;
      }
    });
    $('heatmapa').innerHTML = h + '</div>';
  }
  $('gMer').addEventListener('change', e => { nast().grafMer = e.target.value; ulozTiche(); vykresliGrafy(); });
  $('gRok').addEventListener('change', e => { nast().grafRok = e.target.value; ulozTiche(); vykresliGrafy(); });
  $('grafyObsah').addEventListener('keydown', e => {
    const k = e.target.closest('.graf-karta');
    if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); zvetsiGraf(k.dataset.graf); }
  });
  // bublina heatmapy
  const bublina = $('bublina');
  function ukazBublinu(cil, x, y) {
    bublina.textContent = cil.dataset.tip; bublina.hidden = false;
    const w = bublina.offsetWidth;
    bublina.style.left = Math.min(innerWidth - w - 6, x + 12) + 'px';
    bublina.style.top = (y - 34) + 'px';
  }
  document.addEventListener('mousemove', e => { const c = e.target.closest && e.target.closest('[data-tip]'); if (c) ukazBublinu(c, e.clientX, e.clientY); else bublina.hidden = true; });
  document.addEventListener('focusin', e => { const c = e.target.closest && e.target.closest('.hb[data-tip]'); if (c) { const r = c.getBoundingClientRect(); ukazBublinu(c, r.left, r.top); } else bublina.hidden = true; });

  /* ════════════════ NÁKLADY A ZÁLOHY ════════════════ */
  const PERIODY = { 1: 'měsíčně', 3: 'čtvrtletně', 6: 'pololetně', 12: 'ročně' };
  function vykresliNaklady() {
    const el = $('nakladyObsah'), o = obj();
    if (!o) { el.innerHTML = prazdnyUvod(); return; }
    const d0 = J.dnes(), [rokDnes] = J.rokMesic(d0);
    let h = '';
    // zálohy
    const zal = data.zalohy.filter(z => z.objektId === o.id).sort((a, b) => a.od < b.od ? 1 : -1);
    h += `<div class="karta"><h3>🧾 Zálohy a vyúčtování <span class="vpravo"><button class="btn male" data-prikaz="zalohaNova">✚ Zálohy</button></span></h3>`;
    if (!zal.length) h += `<p class="pozn">Zadejte zúčtovací období (obvykle rok) a výši měsíční zálohy. Stránka porovná zaplacené zálohy s odhadem nákladů k dnešku, promítne výsledek na konec období a navrhne vhodnou zálohu. Potřebuje k tomu ceník.</p>`;
    zal.forEach(z => {
      const s = J.stavZalohy(data, z, d0);
      const skoncilo = s.do <= d0;
      const nZapl = s.platby.filter(d => d <= d0).length, nPlateb = s.platby.length;
      const zaplTxt = skoncilo ? `Zaplaceno celkem (${nZapl} z ${nPlateb} plateb)` : `Zaplaceno k dnešku (${nZapl} z ${nPlateb} plateb)`;
      const nakladyTxt = skoncilo ? 'Náklady za období (odhad)' : 'Projekce nákladů na celé období';
      h += `<div class="karta" style="background:var(--bg-panel);margin-bottom:10px">
        <h3><span class="barva-k" style="--k:${kVar(z.komodita)}"></span>${esc(nazevKomodity(z.komodita))} · ${fmtDatum(z.od)} – ${fmtDatum(z.do)}
          <span class="ztlum" style="font-weight:400">${fmtKc(z.castka)} <span>${PERIODY[z.perioda]}</span></span>
          <span class="vpravo"><button class="btn male" data-prikaz="upravZalohu:${esc(z.id)}">✎ Upravit</button></span></h3>
        <div class="prubeh" title="uplynulo ${fmt(s.pomer * 100)} % období"><div style="width:${(s.pomer * 100).toFixed(1)}%"></div></div>
        <div class="tab-obal"><table class="tab"><tbody>
          <tr><td>${zaplTxt}</td><td class="c">${fmtKc(s.zaplaceno)}</td></tr>
          ${skoncilo ? '' : `<tr><td>Odhad nákladů k dnešku${s.odhadKDnesku ? ` <span class="ztlum">(z toho dopočteno ${fmtKc(s.odhadKDnesku)})</span>` : ''}</td><td class="c">${fmtKc(s.nakladyKDnesku)}</td></tr>
          <tr><td><b>Průběžně k dnešku</b></td><td class="c">${saldoHtml(s.saldoKDnesku)}</td></tr>`}
          <tr><td>${nakladyTxt}${s.odhadCelkem ? ` <span class="ztlum">(z toho odhadem ${fmtKc(s.odhadCelkem)})</span>` : ''}</td><td class="c">${fmtKc(s.nakladyCelkem)}</td></tr>
          <tr><td><b>Odhad vyúčtování</b> (předpis ${fmtKc(s.predpis)})</td><td class="c">${saldoHtml(s.saldoKonec)}</td></tr>
          ${z.vyuctovano != null ? `<tr><td>Skutečné vyúčtování</td><td class="c">${saldoHtml(z.vyuctovano)} <span class="ztlum">(odchylka odhadu ${fmtKc(s.saldoKonec - z.vyuctovano)})</span></td></tr>` : ''}
          ${skoncilo ? '' : `<tr><td>Záloha odpovídající odhadu na celé období</td><td class="c"><b>${fmtKc(s.doporucena)}</b></td></tr>
          ${s.doporucenaZbytek != null ? `<tr><td>Záloha pro vyrovnání do konce období (${s.zbyva} plateb)</td><td class="c">${fmtKc(s.doporucenaZbytek)}</td></tr>` : ''}`}
        </tbody></table></div>
        ${s.chybiCenik ? '<p class="pozn varuj">⚠ Pro část spotřeby chybí ceník – náklady jsou podhodnocené.</p>' : ''}
        ${s.pokrytoOd != null && s.pokrytoOd > s.od + 3 ? `<p class="pozn varuj">⚠ Odečty začínají až ${fmtDen(s.pokrytoOd)} – spotřeba za ${s.pokrytoOd - s.od} dní na začátku období není započtená a přeplatek vychází nadsazený. Zadejte odečet k začátku období (stav z minulého vyúčtování, zdroj „dodavatel“).</p>` : ''}
        ${z.poznamka ? `<p class="pozn" data-i18n="ne">${esc(z.poznamka)}</p>` : ''}</div>`;
    });
    h += '</div>';

    // náklady po měsících
    const kom = J.komodityObjektu(data, o.id).filter(k => J.cenikyKomodity(data, o.id, k).length);
    const roky = [...new Set(data.odecty.filter(x => { const m = merById(x.meridloId); return m && m.objektId === o.id; }).map(x => +x.datum.slice(0, 4)))];
    if (!roky.includes(rokDnes)) roky.push(rokDnes);
    roky.sort((a, b) => b - a);
    const rok = roky.includes(+nast().nRok) ? +nast().nRok : rokDnes;
    h += `<div class="karta"><h3>📆 Náklady po měsících <span class="vpravo"><label class="pozn">Rok <select class="vstup uzky" id="nRok">${roky.map(r => `<option${r === rok ? ' selected' : ''}>${r}</option>`).join('')}</select></label></span></h3>`;
    if (!kom.length) h += `<p class="pozn">Zatím není zadaný žádný ceník. Opište z ceníku nebo vyúčtování dodavatele cenu za jednotku, stálé měsíční platby a sazbu DPH.</p><p style="margin-top:8px"><button class="btn primary" data-prikaz="cenikNovy">✚ Zadat ceník</button></p>`;
    else {
      const projekce = rok >= rokDnes ? { doDne: J.zacatekMesice(rok + 1, 1) } : {};
      const mes = J.nakladyPoMesicich(data, o.id, J.ymKlic(rok, 1), J.ymKlic(rok, 12), projekce);
      const sum = { celkem: 0, odhad: 0, bezDph: 0 }; const sumK = {};
      h += `<div class="tab-obal"><table class="tab"><thead><tr><th>Měsíc</th>${kom.map(k => `<th class="c"><span class="barva-k" style="--k:${kVar(k)}"></span>${esc(J.infoKomodity(data, k).nazev)}</th>`).join('')}<th class="c">Celkem s DPH</th><th class="c">bez DPH</th></tr></thead><tbody>`;
      mes.forEach(z => {
        const nic = !Object.values(z.komodity).some(x => x.mnozstvi || x.stale);
        const odh = z.odhad > 0.5 && Math.abs(z.odhad - z.celkem) < 0.5 ? ' odhad' : '';
        h += `<tr><td>${ymNazev(z.ym)}${z.odhad > 0.5 ? ' <span class="ztlum" title="spotřeba za posledním odečtem dopočtená odhadem">≈</span>' : ''}</td>${kom.map(k => {
          const x = z.komodity[k];
          if (!x || (!x.mnozstvi && !x.stale)) return '<td class="c ztlum">—</td>';
          sumK[k] = (sumK[k] || 0) + x.celkem;
          return `<td class="c${odh}" title="${esc(fmt(x.mnozstvi, 2) + ' ' + J.infoKomodity(data, k).jednotka + (x.stale ? ' · ' + tr('stálé platby') + ' ' + fmtKc(x.stale) : ''))}">${fmtKc(x.celkem)}</td>`;
        }).join('')}<td class="c${odh}"><b>${nic ? '—' : fmtKc(z.celkem)}</b></td><td class="c ztlum">${nic ? '—' : fmtKc(z.bezDph)}</td></tr>`;
        sum.celkem += z.celkem; sum.odhad += z.odhad; sum.bezDph += z.bezDph;
      });
      h += `</tbody><tfoot><tr><td>Celkem ${rok}</td>${kom.map(k => `<td class="c">${fmtKc(sumK[k] || 0)}</td>`).join('')}<td class="c">${fmtKc(sum.celkem)}</td><td class="c">${fmtKc(sum.bezDph)}</td></tr></tfoot></table></div>`;
      const poznOdhad = sum.odhad > 0.5 ? `≈ a kurzíva = dopočteno odhadem za posledním odečtem (celkem ${fmtKc(sum.odhad)}).` : '';
      const spanOdhad = poznOdhad ? '<span>' + poznOdhad + '</span> ' : '';
      h += `<p class="pozn" style="margin-top:6px">${spanOdhad}<span>Náklady jsou odhad podle vašich ceníků (spotřeba × cena + stálé platby, s DPH); skutečné vyúčtování se může lišit zaokrouhlením a poplatky.</span></p>`;
      const bez = J.komodityObjektu(data, o.id).filter(k => !kom.includes(k) && k !== 'fve');
      if (bez.length) h += `<p class="pozn">Bez ceníku: ${bez.map(k => esc(J.infoKomodity(data, k).nazev)).join(', ')}.</p>`;
    }
    h += '</div>';

    // ceníky
    const cen = data.ceniky.filter(c => c.objektId === o.id);
    h += `<div class="karta"><h3>🏷️ Ceníky <span class="vpravo"><button class="btn male" data-prikaz="cenikNovy">✚ Ceník</button></span></h3>`;
    if (!cen.length) h += '<p class="pozn">Ceník platí od zadaného data až do dalšího ceníku stejné komodity. Při změně ceny jen přidejte nový ceník s novým datem.</p>';
    else {
      h += `<div class="tab-obal"><table class="tab"><thead><tr><th>Komodita</th><th>Platí od</th><th class="c">Cena / jedn.</th><th class="c">NT</th><th class="c">Stálé / měs.</th><th class="c">DPH</th><th>Poznámka</th><th></th></tr></thead><tbody>`;
      cen.slice().sort((a, b) => a.komodita < b.komodita ? -1 : a.komodita > b.komodita ? 1 : a.od < b.od ? 1 : -1).forEach(c => {
        const inf = J.infoKomodity(data, c.komodita);
        const jedn = c.prepocet ? 'kWh' : inf.jednotka;
        h += `<tr><td style="white-space:nowrap"><span class="barva-k" style="--k:${kVar(c.komodita)}"></span>${esc(inf.nazev)}</td><td>${fmtDatum(c.od)}</td>
          <td class="c">${c.cena == null ? '—' : fmt(c.cena, 2) + ' Kč/' + esc(jedn)}${c.prepocet ? `<br><span class="pozn">× ${fmt(c.prepocet, 2)} kWh/m³</span>` : ''}</td>
          <td class="c">${c.cenaNT == null ? '—' : fmt(c.cenaNT, 2)}</td><td class="c" data-i18n="ne" title="${esc((c.stale || []).map(s => s.nazev + ' ' + fmt(s.castka, 0)).join(', '))}">${fmtKc(J.staleMesicne(c))}</td>
          <td class="c">${fmt(c.dph, 0)} %${c.sDph ? '' : ` <span class="ztlum">(${tr('ceny bez DPH')})</span>`}</td><td data-i18n="ne">${esc(c.poznamka)}</td>
          <td class="akce"><button class="btn male" data-prikaz="upravCenik:${esc(c.id)}" title="Upravit" aria-label="Upravit">✎</button></td></tr>`;
      });
      h += '</tbody></table></div>';
    }
    h += '</div>';

    // prognóza
    const mer = meridlaObj(false);
    if (mer.length) {
      h += `<div class="karta"><h3>🔮 Prognóza spotřeby</h3><div class="tab-obal"><table class="tab"><thead><tr><th>Měřidlo</th><th class="c">Průměr / den</th><th class="c">Posl. 12 měsíců</th><th class="c">Letos skutečně</th><th class="c">Odhad za ${rokDnes}</th><th class="c">Loni celkem</th></tr></thead><tbody>`;
      mer.forEach(m => {
        const p = J.prognoza(data, m, d0), j = esc(J.jednotka(m));
        if (!p) { h += `<tr><td>${esc(m.nazev)}</td><td class="c ztlum" colspan="5">málo odečtů</td></tr>`; return; }
        h += `<tr><td style="white-space:nowrap"><span class="barva-k" style="--k:${kVar(J.komodita(m))}"></span>${esc(m.nazev)}</td><td class="c">${fmt(p.denne, desDen(m))} ${j}</td>
          <td class="c">${p.posl12 == null ? '<span class="ztlum" title="méně než rok dat – přepočteno z průměru">≈ ' + fmt(p.rocniOdhad, 0) + '</span>' : fmt(p.posl12, 0)} ${j}</td>
          <td class="c">${fmt(p.letos, 0)} ${j}</td><td class="c"><b>${fmt(p.odhadRok, 0)} ${j}</b></td><td class="c">${p.loni == null ? '—' : fmt(p.loni, 0) + ' ' + j}</td></tr>`;
      });
      h += `</tbody></table></div><p class="pozn" style="margin-top:6px">Odhad zbytku roku vychází z loňských stejných měsíců (sezónnost) upravených o trend posledního roku, jinak z průměru posledních až 365 dní.</p></div>`;
    }
    el.innerHTML = h;
    const sel = $('nRok'); if (sel) sel.addEventListener('change', e => { nast().nRok = e.target.value; ulozTiche(); vykresliNaklady(); });
  }

  /* ---------- ceník ---------- */
  let cenikId = null;
  function moznostiKomodit(vse) {
    const o = obj(), k = J.komodityObjektu(data, o.id);
    Object.keys(J.KOMODITY).forEach(x => { if (!k.includes(x)) k.push(x); });
    return (vse ? '<option value="vse">všechny komodity objektu</option>' : '') + k.map(x => `<option value="${esc(x)}">${J.infoKomodity(data, x).ikona} ${esc(J.infoKomodity(data, x).nazev)}</option>`).join('');
  }
  function radekStale(s) {
    const d = document.createElement('div');
    d.className = 'stale-radek';
    d.innerHTML = `<input class="vstup" data-s="nazev" placeholder="např. jistič" maxlength="40" aria-label="Název platby"><input class="vstup" data-s="castka" inputmode="decimal" placeholder="Kč/měs." aria-label="Kč za měsíc"><button type="button" class="btn male" aria-label="Odebrat platbu" title="Odebrat">✕</button>`;
    d.querySelector('[data-s="nazev"]').value = s ? s.nazev : '';
    d.querySelector('[data-s="castka"]').value = s ? String(s.castka).replace('.', ',') : '';
    d.querySelector('button').onclick = () => d.remove();
    $('cStale').appendChild(d);
  }
  function cenikPopisky() {
    const k = $('cKom').value, inf = J.infoKomodity(data, k);
    const prep = J.cislo($('cPrepocet').value);
    $('cNTPole').hidden = k !== 'el';
    $('cPrepPole').hidden = k !== 'plyn';
    const jedn = k === 'plyn' && prep ? 'kWh' : inf.jednotka || 'jedn.';
    $('cCenaPopis').textContent = k === 'el' ? `Cena VT / jednotarif (Kč/${jedn})` : k === 'pretok' ? `Výkupní cena (Kč/${jedn})` : `Cena za jednotku (Kč/${jedn})`;
  }
  function otevriCenik(id) {
    if (!obj()) return dlg().info('Nejdřív založte objekt.');
    cenikId = id;
    const c = id ? data.ceniky.find(x => x.id === id) : null;
    $('cKom').innerHTML = moznostiKomodit(false);
    $('cTitul').textContent = c ? 'Upravit ceník' : 'Nový ceník';
    $('cKom').value = c ? c.komodita : (J.komodityObjektu(data, obj().id)[0] || 'el');
    $('cOd').value = c ? c.od : dnesIso();
    $('cCena').value = c && c.cena != null ? String(c.cena).replace('.', ',') : '';
    $('cCenaNT').value = c && c.cenaNT != null ? String(c.cenaNT).replace('.', ',') : '';
    $('cPrepocet').value = c && c.prepocet != null ? String(c.prepocet).replace('.', ',') : '';
    $('cDph').value = c ? String(c.dph).replace('.', ',') : '21';
    $('cSDph').checked = c ? c.sDph : true;
    $('cPoznamka').value = c ? c.poznamka : '';
    $('cStale').innerHTML = '';
    (c ? c.stale : []).forEach(radekStale);
    if (!c) {
      // nový ceník stejné komodity převezme poslední hodnoty – stačí přepsat, co se změnilo
      const pred = J.cenikyKomodity(data, obj().id, $('cKom').value).pop();
      if (pred) { $('cCena').value = pred.cena != null ? String(pred.cena).replace('.', ',') : ''; $('cCenaNT').value = pred.cenaNT != null ? String(pred.cenaNT).replace('.', ',') : ''; $('cPrepocet').value = pred.prepocet != null ? String(pred.prepocet).replace('.', ',') : ''; $('cDph').value = String(pred.dph).replace('.', ','); $('cSDph').checked = pred.sDph; pred.stale.forEach(radekStale); }
      else radekStale(null);
    }
    $('cSmazat').hidden = !c;
    cenikPopisky();
    $('dlgCenik').showModal();
  }
  $('cKom').addEventListener('change', cenikPopisky);
  $('cPrepocet').addEventListener('input', cenikPopisky);
  $('cStalePridat').addEventListener('click', () => radekStale(null));
  $('formCenik').addEventListener('submit', e => {
    e.preventDefault();
    const od = J.ctiDatum($('cOd').value);
    if (!od) return dlg().chyba('Zadejte datum platnosti.');
    const cena = J.cislo($('cCena').value);
    const stale = [...$('cStale').querySelectorAll('.stale-radek')].map(r => ({ nazev: r.querySelector('[data-s="nazev"]').value.trim(), castka: J.cislo(r.querySelector('[data-s="castka"]').value) || 0 })).filter(s => s.castka);
    if (cena == null && !stale.length) return dlg().chyba('Zadejte cenu za jednotku nebo aspoň jednu stálou platbu.');
    const k = $('cKom').value;
    const c = cenikId ? data.ceniky.find(x => x.id === cenikId) : { id: J.noveId('c'), objektId: obj().id };
    if (!cenikId) data.ceniky.push(c);
    Object.assign(c, { komodita: k, od, cena, cenaNT: k === 'el' ? J.cislo($('cCenaNT').value) : null, prepocet: k === 'plyn' ? J.cislo($('cPrepocet').value) : null,
      stale, dph: J.cislo($('cDph').value) == null ? 0 : J.cislo($('cDph').value), sDph: $('cSDph').checked, poznamka: $('cPoznamka').value.trim() });
    J.serad(data); uloz();
    $('dlgCenik').close(); vse();
    dlg().info('Ceník uložen.');
  });
  $('cSmazat').addEventListener('click', async () => {
    if (!await dlg().potvrd('Smazat tento ceník?', { ok: 'Smazat' })) return;
    data.ceniky = data.ceniky.filter(x => x.id !== cenikId);
    uloz(); $('dlgCenik').close(); vse();
  });

  /* ---------- zálohy ---------- */
  let zalohaId = null;
  function otevriZalohu(id) {
    if (!obj()) return dlg().info('Nejdřív založte objekt.');
    zalohaId = id;
    const z = id ? data.zalohy.find(x => x.id === id) : null;
    $('zKom').innerHTML = moznostiKomodit(true);
    $('zTitul').textContent = z ? 'Upravit zálohy' : 'Nové zálohy';
    const [y] = J.rokMesic(J.dnes());
    $('zKom').value = z ? z.komodita : (J.komodityObjektu(data, obj().id)[0] || 'el');
    $('zOd').value = z ? z.od : `${y}-01-01`;
    $('zDo').value = z ? z.do : `${y}-12-31`;
    $('zCastka').value = z ? String(z.castka).replace('.', ',') : '';
    $('zPerioda').value = z ? String(z.perioda) : '1';
    $('zDen').value = z ? z.den : (nast().denPlatby || 15);
    $('zVyuct').value = z && z.vyuctovano != null ? String(z.vyuctovano).replace('.', ',') : '';
    $('zPoznamka').value = z ? z.poznamka : '';
    $('zSmazat').hidden = !z;
    $('dlgZaloha').showModal();
  }
  $('formZaloha').addEventListener('submit', e => {
    e.preventDefault();
    const od = J.ctiDatum($('zOd').value), dok = J.ctiDatum($('zDo').value), castka = J.cislo($('zCastka').value);
    if (!od || !dok || J.den(dok) < J.den(od)) return dlg().chyba('Zadejte platné zúčtovací období (od ≤ do).');
    if (castka == null || castka < 0) return dlg().chyba('Zadejte výši zálohy.');
    const z = zalohaId ? data.zalohy.find(x => x.id === zalohaId) : { id: J.noveId('z'), objektId: obj().id };
    if (!zalohaId) data.zalohy.push(z);
    Object.assign(z, { komodita: $('zKom').value, od, do: dok, castka, perioda: +$('zPerioda').value, den: Math.max(1, Math.min(28, +$('zDen').value || 15)),
      vyuctovano: J.cislo($('zVyuct').value), poznamka: $('zPoznamka').value.trim() });
    nast().denPlatby = z.den;
    uloz(); $('dlgZaloha').close(); vse();
    dlg().info('Zálohy uloženy.');
  });
  $('zSmazat').addEventListener('click', async () => {
    if (!await dlg().potvrd('Smazat tyto zálohy?', { ok: 'Smazat' })) return;
    data.zalohy = data.zalohy.filter(x => x.id !== zalohaId);
    uloz(); $('dlgZaloha').close(); vse();
  });

  /* ════════════════ MĚŘIDLA ════════════════ */
  function vykresliMeridla() {
    const el = $('meridlaObsah'), o = obj();
    $('nCejch').value = nast().cejchDni; $('nOdecet').value = nast().odecetDni; $('nVysoka').value = nast().vysokaNasobek;
    infoUloziste();
    if (!o) { el.innerHTML = prazdnyUvod(); return; }
    const mer = meridlaObj(), d0 = J.dnes();
    let h = `<div class="karta"><h3>🏠 ${esc(o.nazev)} <span class="vpravo"><button class="btn male" data-prikaz="objUpravit">✎ Přejmenovat</button><button class="btn male" data-prikaz="objNovy">✚ Další objekt</button></span></h3>
      ${o.poznamka ? `<p class="pozn" data-i18n="ne">${esc(o.poznamka)}</p>` : ''}<p class="pozn">Objektů celkem: ${data.objekty.length}. Přepínají se v liště nahoře.</p></div>`;
    if (!mer.length) h += `<div class="karta prazdne"><div class="ikona">🔧</div><h3>Žádná měřidla</h3><p>Přidejte první měřidlo – druh určuje jednotku, ikonu a výpočet nákladů.</p><div class="tlacitka"><button class="btn primary" data-prikaz="meridloNove">✚ Přidat měřidlo</button></div></div>`;
    const karta = (m, i, n) => {
      const r = odectyMeridla(m.id), p = r[r.length - 1], c = J.cejchStav(m, d0, nast().cejchDni);
      return `<div class="mer-karta${m.archiv ? ' archiv' : ''}" style="--k:${kVar(J.komodita(m))}">
        <div class="hl">${J.typ(m).ikona} ${esc(m.nazev)} <span class="stitek">${esc(J.typ(m).nazev)}</span>${m.archiv ? ' <span class="stitek">archiv</span>' : ''}</div>
        <dl>
          <dt>Jednotka</dt><dd>${esc(J.jednotka(m)) || '—'}</dd>
          <dt>Výrobní číslo</dt><dd data-i18n="ne">${esc(m.cislo) || '—'}</dd>
          <dt>Umístění</dt><dd data-i18n="ne">${esc(m.umisteni) || '—'}</dd>
          <dt>Ověření do</dt><dd>${m.cejchDo ? fmtDatum(m.cejchDo) + (c && c.stav !== 'ok' ? ` <span class="stitek ${c.stav === 'propadly' ? 'chyba' : 'var'}">${c.stav === 'propadly' ? 'propadlé' : 'za ' + c.zbyva + ' dní'}</span>` : '') : '—'}</dd>
          <dt>Odečty</dt><dd>${r.length ? `${r.length} (${fmtDatum(r[0].datum)} – ${fmtDatum(p.datum)})` : 'zatím žádné'}</dd>
          ${p ? `<dt>Poslední stav</dt><dd>${m.typ === 'el2' ? `VT ${fmt(p.stav, des(m))} · NT ${fmt(p.stavNT, des(m))}` : fmt(p.stav, des(m))}</dd>` : ''}
          ${m.poznamka ? `<dt>Poznámka</dt><dd data-i18n="ne">${esc(m.poznamka)}</dd>` : ''}
        </dl>
        <div class="tlacitka">
          <button class="btn male" data-prikaz="upravMeridlo:${esc(m.id)}">✎ Upravit</button>
          ${m.archiv ? '' : `<button class="btn male" data-prikaz="novyMer:${esc(m.id)}">✚ Odečet</button><button class="btn male" data-prikaz="vymenaMer:${esc(m.id)}">🔄 Výměna</button>`}
          <button class="btn male" data-prikaz="odectyMer:${esc(m.id)}">📋</button><button class="btn male" data-prikaz="grafMer:${esc(m.id)}">📈</button>
          <button class="btn male" data-prikaz="posun:${esc(m.id)}" data-smer="-1" title="Posunout dřív" aria-label="Posunout dřív"${i === 0 ? ' disabled' : ''}>↑</button><button class="btn male" data-prikaz="posun:${esc(m.id)}" data-smer="1" title="Posunout dál" aria-label="Posunout dál"${i === n - 1 ? ' disabled' : ''}>↓</button>
        </div></div>`;
    };
    if (mer.length) h += `<div class="mrizka" style="margin-bottom:14px">${mer.map((m, i) => karta(m, i, mer.length)).join('')}</div>`;
    el.innerHTML = h;
  }
  async function infoUloziste() {
    const n = data.odecty.length;
    let txt = `Uloženo ${n} odečtů (${fmt(JSON.stringify(data).length / 1024, 0)} kB)`;
    if (!ukazka) { try { txt += `, fotek ${(await F.klice()).length}`; } catch (e) { /* bez IndexedDB */ } }
    $('infoUloziste').textContent = txt + '.';
  }
  [['nCejch', 'cejchDni', 0, 730], ['nOdecet', 'odecetDni', 7, 400], ['nVysoka', 'vysokaNasobek', 1.5, 20]].forEach(([id, k, min, max]) => {
    $(id).addEventListener('change', e => { const v = J.cislo(e.target.value); if (v == null) return; nast()[k] = Math.max(min, Math.min(max, v)); uloz(); });
  });
  function posunMeridlo(id, smer) {
    const mer = meridlaObj();
    const i = mer.findIndex(m => m.id === id), j = i + smer;
    if (i < 0 || j < 0 || j >= mer.length) return;
    [mer[i], mer[j]] = [mer[j], mer[i]];
    mer.forEach((m, k) => { m.poradi = k; });
    uloz(); vse();
  }

  /* ---------- dialog měřidla ---------- */
  let meridloId = null;
  $('mTyp').innerHTML = Object.keys(J.TYPY).map(t => `<option value="${t}">${J.TYPY[t].ikona} ${esc(J.TYPY[t].nazev)}</option>`).join('');
  const TYP_INFO = {
    el: 'Jednotarifový elektroměr – jeden stav v kWh.',
    el2: 'Dvoutarifový elektroměr – dvě registrová čísla: VT (vysoký tarif, často 1.8.1) a NT (nízký tarif, 1.8.2). Spotřeba je jejich součet, cena se počítá zvlášť.',
    voda: 'Vodoměr studené vody v m³ (obvykle 3 desetinná místa).',
    tuv: 'Vodoměr teplé vody (TUV) v m³ – v bytovém domě se často účtuje zvlášť.',
    plyn: 'Plynoměr v m³. V ceníku lze zadat přepočet m³ → kWh z vyúčtování.',
    teplo: 'Měřič tepla (kalorimetr) v GJ – dálkové topení.',
    fve: 'Výroba fotovoltaiky (střídač) – do nákladů se nepočítá, slouží k přehledu a výpočtu vlastní spotřeby.',
    pretok: 'Přetok do sítě (registr 2.8.0) – v nákladech se počítá jako příjem podle výkupní ceny v ceníku.',
    vlastni: 'Libovolné měřidlo s vlastní jednotkou (motohodiny, peletky v kg, dešťovka…). Ceník se zadává zvlášť pro toto měřidlo.',
  };
  function typZmena(prvni) {
    const t = $('mTyp').value;
    $('mJednotkaPole').hidden = t !== 'vlastni';
    $('mTypInfo').textContent = TYP_INFO[t] || '';
    const nazev = $('mNazev');
    if (!prvni && (!nazev.value || Object.values(J.TYPY).some(x => x.kratce === nazev.value))) nazev.value = J.TYPY[t].kratce;
  }
  $('mTyp').addEventListener('change', () => typZmena(false));
  function otevriMeridlo(id) {
    if (!obj()) { dlg().info('Nejdřív založte objekt.'); return novyObjekt(); }
    meridloId = id;
    const m = id ? merById(id) : null;
    $('mTitul').textContent = m ? 'Upravit měřidlo' : 'Nové měřidlo';
    const vyuzite = new Set(meridlaObj().map(x => x.typ));
    $('mTyp').value = m ? m.typ : (['el', 'voda', 'plyn', 'tuv', 'teplo'].find(t => !vyuzite.has(t)) || 'vlastni');
    $('mNazev').value = m ? m.nazev : J.TYPY[$('mTyp').value].kratce;
    $('mJednotka').value = m ? m.jednotka : '';
    $('mCislo').value = m ? m.cislo : '';
    $('mUmisteni').value = m ? m.umisteni : '';
    $('mDes').value = m && m.desetinna != null ? String(m.desetinna) : '';
    $('mCejch').value = m ? m.cejchDo : '';
    $('mPoznamka').value = m ? m.poznamka : '';
    $('mArchiv').checked = !!(m && m.archiv);
    $('mSmazat').hidden = !m;
    typZmena(true);
    $('dlgMeridlo').showModal();
    $('mNazev').focus();
  }
  $('formMeridlo').addEventListener('submit', e => {
    e.preventDefault();
    const nazev = $('mNazev').value.trim();
    if (!nazev) return dlg().chyba('Zadejte název měřidla.');
    const novy = !meridloId;
    const m = meridloId ? merById(meridloId) : { id: J.noveId('m'), objektId: obj().id, poradi: meridlaObj().length };
    if (novy) data.meridla.push(m);
    Object.assign(m, { typ: $('mTyp').value, nazev, jednotka: $('mTyp').value === 'vlastni' ? $('mJednotka').value.trim() : '', cislo: $('mCislo').value.trim(),
      umisteni: $('mUmisteni').value.trim(), desetinna: $('mDes').value === '' ? null : +$('mDes').value, cejchDo: $('mCejch').value || '',
      poznamka: $('mPoznamka').value.trim(), archiv: $('mArchiv').checked });
    uloz(); $('dlgMeridlo').close(); vse();
    dlg().info(novy ? `Měřidlo ${nazev} přidáno.` : 'Měřidlo uloženo.');
  });
  $('mSmazat').addEventListener('click', async () => {
    const m = merById(meridloId); if (!m) return;
    const r = odectyMeridla(m.id);
    if (!await dlg().potvrd(r.length ? `Smazat měřidlo ${m.nazev} včetně ${r.length} odečtů? Nejde to vrátit.\n\nPokud se jen přestalo používat, raději ho archivujte – historie zůstane.` : `Smazat měřidlo ${m.nazev}?`, { ok: 'Smazat' })) return;
    r.forEach(o => smazFoto(o.foto));
    data.odecty = data.odecty.filter(o => o.meridloId !== m.id);
    data.meridla = data.meridla.filter(x => x !== m);
    data.ceniky = data.ceniky.filter(c => c.komodita !== 'm:' + m.id);
    uloz(); $('dlgMeridlo').close(); vse();
  });

  /* ---------- objekty ---------- */
  async function novyObjekt() {
    const nazev = ((await dlg().zeptej('Název objektu (např. Byt, Rodinný dům, Chata):', data.objekty.length ? '' : 'Domácnost')) || '').trim();
    if (!nazev) return;
    const o = { id: J.noveId('obj'), nazev, adresa: '', poznamka: '' };
    data.objekty.push(o);
    data.nastaveni.objekt = o.id;
    uloz();
    prepniPohled('meridla');
    otevriMeridlo(null);
  }
  async function upravObjekt() {
    const o = obj(); if (!o) return novyObjekt();
    const nazev = ((await dlg().zeptej('Nový název objektu:', o.nazev)) || '').trim();
    if (!nazev) return;
    o.nazev = nazev; uloz(); vse();
  }
  async function smazObjekt() {
    const o = obj(); if (!o) return;
    const mer = data.meridla.filter(m => m.objektId === o.id);
    const ids = new Set(mer.map(m => m.id));
    const odc = data.odecty.filter(x => ids.has(x.meridloId));
    if (!await dlg().potvrd(`Smazat objekt ${o.nazev} se všemi měřidly (${mer.length}), odečty (${odc.length}), ceníky a zálohami? Nejde to vrátit.`, { ok: 'Smazat objekt' })) return;
    odc.forEach(x => smazFoto(x.foto));
    data.odecty = data.odecty.filter(x => !ids.has(x.meridloId));
    data.meridla = data.meridla.filter(m => m.objektId !== o.id);
    data.ceniky = data.ceniky.filter(c => c.objektId !== o.id);
    data.zalohy = data.zalohy.filter(z => z.objektId !== o.id);
    data.objekty = data.objekty.filter(x => x !== o);
    data.nastaveni.objekt = data.objekty.length ? data.objekty[0].id : null;
    uloz(); vse();
    dlg().info('Objekt smazán.');
  }

  /* ════════════════ DATA: export, import, ukázka ════════════════ */
  async function otevriExport() {
    const n = data.odecty.filter(o => o.foto).length;
    $('eFotky').checked = false; $('eFotky').disabled = !n;
    $('eFotkyInfo').textContent = n ? `(${n})` : '(žádné)';
    $('dlgExport').showModal();
  }
  $('formExport').addEventListener('submit', async e => {
    e.preventDefault();
    const vystup = Object.assign({ format: 'domaci-odecty', exportovano: new Date().toISOString() }, JSON.parse(JSON.stringify(data)));
    if ($('eFotky').checked) {
      vystup.fotky = {};
      for (const o of data.odecty) {
        if (!o.foto) continue;
        const b = await nactiFoto(o.foto);
        if (b) vystup.fotky[o.foto] = await F.naDataUrl(b);
      }
    }
    stahni(`odecty-${dnesIso()}.json`, JSON.stringify(vystup, null, 1), 'application/json');
    $('dlgExport').close();
    dlg().info(`Exportováno ${data.odecty.length} odečtů` + (vystup.fotky ? ` a ${Object.keys(vystup.fotky).length} fotek.` : '.'));
  });
  $('souborJson').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let vys;
    try { const obj2 = JSON.parse(await f.text()); vys = J.nactiCokoli(obj2); vys.fotky = obj2 && obj2.fotky; }
    catch (err) { return dlg().chyba('Soubor nejde načíst: ' + (err && err.message || err)); }
    const nove = vys.data;
    const text = `Nahradit současná data (${data.objekty.length} objektů, ${data.odecty.length} odečtů) obsahem souboru (${nove.objekty.length} objektů, ${nove.meridla.length} měřidel, ${nove.odecty.length} odečtů)?` +
      (vys.puvod === 'v1' ? '\n\nSoubor je ve formátu původní verze stránky – převede se.' : '') + (data.odecty.length ? '\n\nTip: nejdřív si současná data exportujte.' : '');
    if (!await dlg().potvrd(text, { ok: 'Nahradit' })) return;
    data = nove;
    let fotek = 0;
    if (vys.fotky && typeof vys.fotky === 'object') {
      for (const [id, url] of Object.entries(vys.fotky)) {
        try { await F.uloz(id, F.zDataUrl(url)); fotek++; } catch (err) { /* fotka se nepovedla */ }
      }
    }
    uloz(); await uklidFotky(); vse();
    dlg().info(`Načteno ${data.odecty.length} odečtů` + (fotek ? ` a ${fotek} fotek.` : '.'));
  });
  function exportCsv(druh) {
    if (!data.odecty.length) return dlg().info('Zatím nejsou žádné odečty k exportu.');
    const o = obj();
    const txt = druh === 'mesice' ? J.exportCsvMesicu(data, o && o.id) : J.exportCsvOdectu(data, o && o.id);
    stahni(`${druh === 'mesice' ? 'spotreba-mesice' : 'odecty'}-${slug(o ? o.nazev : '')}-${dnesIso()}.csv`, txt, 'text/csv;charset=utf-8');
  }
  const TEXT_CHYBY_CSV = { hlavicka: 'chybí sloupce datum, měřidlo a stav', datum: 'neplatné datum', meridlo: 'neznámé měřidlo', stav: 'chybí stav' };
  $('souborCsv').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const kopie = J.normalizuj(JSON.parse(JSON.stringify(data)));
    let vys;
    try { vys = J.importCsvOdectu(kopie, await f.text(), obj() && obj().id); }
    catch (err) { return dlg().chyba('CSV nejde načíst: ' + (err && err.message || err)); }
    const chyby = vys.chyby.slice(0, 8).map(c => tr('řádek {r}: {t}', { r: c.radek, t: tr(TEXT_CHYBY_CSV[c.kod] || c.kod) }) + (c.hodnota ? ' („' + c.hodnota + '“)' : ''));
    if (!vys.pridano && !vys.upraveno) return dlg().chyba('Z CSV se nepodařilo načíst žádný odečet.' + (chyby.length ? '\n' + chyby.join('\n') : '') + '\n\nOčekávané sloupce: datum;měřidlo;stav (měřidlo = název nebo výrobní číslo).');
    if (!await dlg().potvrd(`Import CSV: ${vys.pridano} nových a ${vys.upraveno} přepsaných odečtů.` + (vys.chyby.length ? `\nPřeskočeno ${vys.chyby.length} řádků:\n` + chyby.join('\n') + (vys.chyby.length > 8 ? '\n…' : '') : '') + '\n\nPokračovat?', { ok: 'Importovat' })) return;
    data = kopie; uloz(); vse();
    dlg().info('Odečty z CSV načteny.');
  });
  async function spustUkazku() {
    if (ukazka) return dlg().info('Ukázka už běží.');
    if (data.odecty.length && !await dlg().potvrd('Zobrazit ukázková data? Vaše data zůstanou uložená beze změny – ukázka běží jen v paměti a po jejím ukončení (nebo obnovení stránky) se vrátí vaše data.', { ok: 'Zobrazit ukázku' })) return;
    skutecna = data;
    data = J.ukazkovaData();
    data.nastaveni.pohled = 'prehled';
    ukazka = true;
    prepniPohled('prehled');
    dlg().info('Ukázková data: rodinný dům s elektřinou VT/NT, plynem, vodou a FVE a chata. Nic se neukládá.');
  }
  function ukonciUkazku() {
    if (!ukazka) return;
    data = skutecna || J.prazdna(); skutecna = null; ukazka = false;
    demoFotky.clear();
    prepniPohled(aktivniPohled());
    dlg().info('Ukázka ukončena – zobrazena vaše data.');
  }
  async function smazatVse() {
    if (ukazka) return dlg().info('Během ukázky nejde mazat – nejdřív ukázku ukončete.');
    if (!await dlg().potvrd(`Opravdu smazat všechna data stránky – ${data.objekty.length} objektů, ${data.meridla.length} měřidel, ${data.odecty.length} odečtů, ceníky, zálohy a fotky? Nejde to vrátit.`, { ok: 'Pokračovat' })) return;
    if (!await dlg().potvrd('Poslední kontrola: máte zálohu (Export JSON)? Smazáním přijdete o celou historii odečtů.', { ok: 'Smazat vše' })) return;
    data = J.prazdna(); nacteniSelhalo = false;
    try { localStorage.removeItem(J.KLIC); } catch (e) { /* nic */ }
    try { await F.vymaz(); } catch (e) { /* nic */ }
    vse();
    dlg().info('Všechna data byla smazána.');
  }

  /* ════════════════ TISKOVÁ SESTAVA ════════════════ */
  function otevriTisk() {
    if (!obj() || !meridlaObj().length) return dlg().info('Není co tisknout – nejdřív založte měřidla a zadejte odečty.');
    const [y] = J.rokMesic(J.dnes());
    if (!$('tOd').value) { $('tOd').value = `${y - 1}-01-01`; $('tDo').value = `${y - 1}-12-31`; }
    const rychle = [
      ['Loňský rok', `${y - 1}-01-01`, `${y - 1}-12-31`],
      ['Letos', `${y}-01-01`, dnesIso()],
      ['Posledních 12 měsíců', J.iso(J.dnes() - 365), dnesIso()],
    ];
    data.zalohy.filter(z => z.objektId === obj().id).slice(-3).forEach(z => rychle.push([`Období záloh ${fmtDatum(z.od)} – ${fmtDatum(z.do)}`, z.od, z.do]));
    $('tRychle').innerHTML = rychle.map(([n, a, b]) => `<button type="button" class="btn male" data-od="${a}" data-do="${b}">${esc(n)}</button>`).join('');
    $('dlgTisk').showModal();
  }
  $('tRychle').addEventListener('click', e => { const b = e.target.closest('[data-od]'); if (b) { $('tOd').value = b.dataset.od; $('tDo').value = b.dataset.do; } });
  $('formTisk').addEventListener('submit', e => {
    e.preventDefault();
    const od = J.ctiDatum($('tOd').value), dok = J.ctiDatum($('tDo').value);
    if (!od || !dok || dok < od) return dlg().chyba('Zadejte platné období.');
    $('dlgTisk').close();
    vykresliTisk(J.den(od), J.den(dok) + 1, { odecty: $('tOdecty').checked, mesice: $('tMesice').checked, naklady: $('tNaklady').checked, podpis: $('tPodpis').checked });
  });
  function vykresliTisk(a, b, v) {
    const o = obj(), mer = meridlaObj();
    const ukazkaTxt = ukazka ? ' · <b>UKÁZKOVÁ DATA</b>' : '';
    let h = `<div class="lista-tisku"><button class="btn primary" id="tTisknout">🖨 Tisknout / uložit PDF</button><button class="btn" id="tZavrit">Zavřít náhled</button><span class="pozn">Náhled sestavy – tiskne se jen bílý list.</span></div><div class="list">
      <h1>Přehled odečtů a spotřeby</h1>
      <p><b data-i18n="ne">${esc(o.nazev)}</b>${o.adresa ? ` · <span data-i18n="ne">${esc(o.adresa)}</span>` : ''}</p>
      <p class="pozn"><span>Období ${fmtDen(a)} – ${fmtDen(b - 1)}</span> · <span>vytvořeno ${fmtDatum(dnesIso())}</span>${ukazkaTxt}</p>
      <h2>Souhrn za období</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Měřidlo</th><th>Výrobní číslo</th><th>První odečet v období</th><th>Poslední odečet v období</th><th class="c">Spotřeba mezi nimi</th><th class="c">Spotřeba za období*</th></tr></thead><tbody>`;
    mer.forEach(m => {
      const r = odectyMeridla(m.id).filter(x => { const d = J.den(x.datum); return d >= a && d < b; });
      const j = esc(J.jednotka(m)), d = des(m);
      const st = x => m.typ === 'el2' ? `VT ${fmt(x.stav, d)} / NT ${fmt(x.stavNT, d)}` : fmt(x.stav, d);
      let mezi = '—';
      if (r.length > 1) mezi = fmt(J.soucetMeridla(data, m, J.den(r[0].datum), J.den(r[r.length - 1].datum)).m, d) + ' ' + j;
      const za = J.soucetMeridla(data, m, a, b);
      if (!r.length && !za.dny) return;
      h += `<tr><td>${J.typ(m).ikona} <span data-i18n="ne">${esc(m.nazev)}</span></td><td data-i18n="ne">${esc(m.cislo) || '—'}</td>
        <td>${r.length ? fmtDatum(r[0].datum) + ': ' + st(r[0]) : '—'}</td><td>${r.length ? fmtDatum(r[r.length - 1].datum) + ': ' + st(r[r.length - 1]) : '—'}</td>
        <td class="c">${mezi}</td><td class="c">${za.dny ? fmt(za.m, d) + ' ' + j + (za.dny < b - a ? `<br><span class="pozn">${tr('pokryto {a} z {b} dnů', { a: za.dny, b: b - a })}</span>` : '') : '—'}</td></tr>`;
    });
    h += `</tbody></table></div><p class="pozn">* Rozpočteno na přesné období lineárně podle dnů mezi odečty.</p>`;
    if (v.odecty) {
      const ids = new Set(mer.map(m => m.id));
      const r = data.odecty.filter(x => ids.has(x.meridloId) && J.den(x.datum) >= a && J.den(x.datum) < b);
      h += `<h2>Odečty (${r.length})</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Datum</th><th>Měřidlo</th><th class="c">Stav</th><th>Zdroj</th><th>Poznámka</th></tr></thead><tbody>`;
      r.forEach(x => {
        const m = merById(x.meridloId), d = des(m);
        h += `<tr><td style="white-space:nowrap">${fmtDatum(x.datum)}</td><td data-i18n="ne">${esc(m.nazev)}</td><td class="c">${m.typ === 'el2' ? `VT ${fmt(x.stav, d)} / NT ${fmt(x.stavNT, d)}` : fmt(x.stav, d)} ${esc(J.jednotka(m))}${x.vymena ? ` (${tr('výměna – konec starého')} ${fmt(x.vymena.konec, d)}, ${tr('start nového')} ${fmt(x.vymena.start, d)})` : ''}</td><td>${J.ZDROJE[x.zdroj]}</td><td data-i18n="ne">${esc(x.poznamka)}</td></tr>`;
      });
      h += '</tbody></table></div>';
    }
    if (v.mesice) {
      const ymy = [];
      for (let ym = J.mesicDne(a); ym <= J.mesicDne(b - 1); ym = J.posunMesic(ym, 1)) ymy.push(ym);
      const mesM = mer.map(m => J.mesiceMeridla(data, m).celkem);
      h += `<h2>Spotřeba po měsících</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Měsíc</th>${mer.map(m => `<th class="c"><span data-i18n="ne">${esc(m.nazev)}</span> (${esc(J.jednotka(m))})</th>`).join('')}</tr></thead><tbody>`;
      ymy.forEach(ym => {
        h += `<tr><td>${ymNazev(ym)}</td>${mer.map((m, i) => { const z = mesM[i][ym]; return `<td class="c${z && z.dny < z.dnu ? ' odhad' : ''}">${z && z.dny ? fmt(z.m, des(m) > 1 ? 2 : des(m)) : '—'}</td>`; }).join('')}</tr>`;
      });
      h += '</tbody></table></div><p class="pozn"><span class="odhad">Kurzívou</span> měsíce jen zčásti pokryté odečty.</p>';
    }
    if (v.naklady && data.ceniky.some(c => c.objektId === o.id)) {
      const n = J.naklady(data, o.id, a, b);
      const kom = Object.keys(n.komodity).filter(k => n.komodity[k].celkem || n.komodity[k].mnozstvi);
      const chybiTxt = kom.some(k => n.komodity[k].chybiCenik) ? '<span>* Pro část spotřeby chybí ceník.</span>' : '';
      h += `<h2>Odhad nákladů podle ceníků</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Komodita</th><th class="c">Množství</th><th class="c">Za spotřebu</th><th class="c">Stálé platby</th><th class="c">Celkem s DPH</th><th class="c">bez DPH</th></tr></thead><tbody>`;
      kom.forEach(k => { const x = n.komodity[k], inf = J.infoKomodity(data, k); h += `<tr><td>${esc(inf.nazev)}${x.chybiCenik ? ' *' : ''}</td><td class="c">${fmt(x.mnozstvi, 2)} ${esc(inf.jednotka)}</td><td class="c">${fmtKc(x.variabilni)}</td><td class="c">${fmtKc(x.stale)}</td><td class="c">${fmtKc(x.celkem)}</td><td class="c">${fmtKc(x.bezDph)}</td></tr>`; });
      h += `</tbody><tfoot><tr><td>Celkem</td><td></td><td></td><td></td><td class="c">${fmtKc(n.celkem)}</td><td class="c">${fmtKc(n.bezDph)}</td></tr></tfoot></table></div><p class="pozn"><span>Odhad podle ceníků zadaných uživatelem, do posledního odečtu v období.</span> ${chybiTxt}</p>`;
    }
    if (v.podpis) h += '<div class="podpisy"><div>Předal / odečet provedl</div><div>Převzal</div></div>';
    h += '</div>';
    const t = $('tisk');
    t.innerHTML = h; t.hidden = false;
    $('tTisknout').onclick = () => window.print();
    $('tZavrit').onclick = zavriTisk;
    $('tTisknout').focus();
  }
  function zavriTisk() { $('tisk').hidden = true; $('tisk').innerHTML = ''; }

  /* ════════════════ VYKRESLENÍ A START ════════════════ */
  function vse() {
    vykresliListu();
    const p = aktivniPohled();
    POHLEDY.forEach(x => { $('v-' + x).hidden = x !== p; });
    if (p !== 'grafy') znicGrafy();
    ({ prehled: vykresliPrehled, odecty: vykresliOdecty, grafy: vykresliGrafy, naklady: vykresliNaklady, meridla: vykresliMeridla })[p]();
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (document.querySelector('.nabidka:not([hidden])')) { e.preventDefault(); zavriNabidky(); return; }
      if (!$('tisk').hidden && !document.querySelector('dialog[open]')) { zavriTisk(); return; }
      return;
    }
    const otevreny = document.querySelector('dialog.okno[open]');
    if (otevreny && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      const f = otevreny.querySelector('form');
      if (f && f.querySelector('[type="submit"]')) { e.preventDefault(); f.requestSubmit(); }
      return;
    }
    if (document.querySelector('dialog[open]') || !$('tisk').hidden) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'F1' || e.key === '?') { e.preventDefault(); prikaz('napoveda'); }
    else if (e.code === 'KeyN') { e.preventDefault(); prikaz('novy'); }
    else if (/^Digit[1-5]$/.test(e.code)) { e.preventDefault(); prepniPohled(POHLEDY[+e.code.slice(5) - 1]); }
  });
  // přepnutí tématu → překreslit (grafy čtou barvy z CSS proměnných)
  new MutationObserver(() => vse()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // změna v jiné záložce
  addEventListener('storage', e => { if (e.key === J.KLIC && !ukazka) { nacti(); vse(); } });

  function start() {
    if (window.self === window.top) document.body.classList.add('samostatne');
    nacti();
    vse();
  }
  // dialog.js se načítá s defer – start až po něm
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  // pro testy
  window.ODECTY_STAV = { get data() { return data; }, get ukazka() { return ukazka; }, vse };
})();
