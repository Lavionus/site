/* historicalWeather/data.js – pohled „Moje data“: co je v prohlížeči uložené, které dny chybí,
   stažení dalších let z modelu, uložení do JSON a načtení zpátky. Výpočty děr a formát souboru jsou v jadro.js. */
window.POCASI_DATA = A => {
'use strict';
const { P, G, V, $, f, mn, dnuT, datum, esc, ma, panel, tab, tr, db, stav } = A;
const MODEL = ['T', 'TX', 'TN', 'R', 'NAPADLO', 'G', 'H', 'F', 'OBL'];   // co se stahuje z ERA5 (slunce se u modelu nepoužívá)
const NAZVY = { T: 'Průměrná teplota', TX: 'Maximum', TN: 'Minimum', R: 'Srážky', S: 'Sluneční svit', SNIH: 'Sníh na zemi', NAPADLO: 'Nový sníh', G: 'Nárazy větru', H: 'Vlhkost', F: 'Průměrný vítr', OBL: 'Oblačnost' };
const ZDROJ = { model: 'ERA5 (Copernicus/ECMWF) přes Open-Meteo.com, CC BY 4.0', stanice: 'ČHMÚ, opendata.chmi.cz, CC BY 4.0' };
const PRVNI = 1940;                       // ERA5 na Open-Meteo začíná 1. 1. 1940
const hotove = () => A.dnes() - 7;        // novější dny server ještě mít nemusí
let hlaska = null, beh = null, vse = false, roz = null, rozKlic = '', volba = null;

const jeModel = () => !A.M0.stanice;
const rokZ = d => P.rozloz(d)[0];
function rekni(text, zle) { hlaska = { text: [].concat(text), zle }; }
function bezSlunce(r) { return Object.assign({}, r, { S: null }); }

/* ---------- uložení ---------- */
function stahniSoubor(mista, jm) {
  const t = JSON.stringify(P.baleni(mista, new Date().toISOString())), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = jm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const jmeno = (nazev, r) => `pocasi_${A.bezH(nazev).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${rokZ(r.od)}-${rokZ(r.od + r.n - 1)}.json`;
const popisStanice = m => { const o = { typ: 'stanice', id: m.id, nazev: m.nazev, lat: m.lat, lon: m.lon, vyska: m.vyska, presuny: m.presuny || [] }; if (ma(m.operativniOd)) o.operativniOd = m.operativniOd; return o; };
const zaznam = (m, r, kdy, dop) => m.typ === 'model' ? P.doJson(bezSlunce(r), A.popisModelu(m), ZDROJ.model, kdy) : P.doJson(r, popisStanice(m), ZDROJ.stanice, kdy, dop && dop.rada ? dop : null);
async function ulozAktualni() {
  const M0 = A.M0, R = A.Rz; let kdy = A.dnes();
  if (M0.soubor) kdy = M0.stazeno; else if (M0.stanice) kdy = P.zIso(A.CHMU.stazeno); else { const u = await db.cti(A.klicMista(stav.misto)); if (u) kdy = u.kdy; }
  stahniSoubor([zaznam(Object.assign({}, M0, { typ: M0.stanice ? 'stanice' : 'model' }), R, kdy, M0.stanice ? await db.cti(klicD()) : null)], jmeno(M0.nazev, R));
}
const nazevZ = (k, u) => u.misto ? u.misto.nazev : (stav.mista.find(m => A.klicMista(m) === k) || { nazev: k }).nazev;
const mistoZ = (k, u) => u.misto || Object.assign({ typ: 'model' }, stav.mista.find(m => A.klicMista(m) === k) || { nazev: k, lat: +k.split(',')[0], lon: +k.split(',')[1] });
const mista = v => v.filter(q => !q[0].startsWith('doplnek:')), dopZ = (v, k) => (v.find(q => q[0] === 'doplnek:' + k) || [])[1];
async function ulozVse() {
  const c = await db.vse(), v = mista(c); if (!v.length) return;
  stahniSoubor(v.map(([k, u]) => zaznam(mistoZ(k, u), u.rada, u.kdy, dopZ(c, k))), `pocasi_vsechna_mista_${P.isoZ(A.dnes())}.json`);
}

/* ---------- načtení ---------- */
function vyber() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => { if (i.files[0]) nactiSoubor(i.files[0]); }; i.click(); }
const souhrn = r => { const n = P.dnySDirou(P.uplnost(r)); return `${datum(r.od)} – ${datum(r.od + r.n - 1)}, ${n ? `s dírou: ${dnuT(n)}` : 'bez děr'}`; };
async function nactiSoubor(soubor) {
  let q; try { q = P.zJson(await soubor.text()); } catch (e) { if (!A.R) { Dialog.chyba(e.message); return; } rekni([`Soubor ${soubor.name} se nenačetl.`, e.message], true); A.jdi('data'); return; }
  const rad = []; let prvni = null;
  for (const x of q) {
    let m = x.misto, r = x.rada, kdy = x.stazeno, pozn = '';
    if (m.typ === 'stanice') m = Object.assign({}, m, { typ: 'soubor', stazeno: kdy });
    else {
      r = bezSlunce(r); const u = await db.cti(A.klicMista(m));
      /* co už v prohlížeči je, se nezahodí: řady se spojí a kde se liší, platí později stažená */
      if (u) { const s = bezSlunce(u.rada); r = u.kdy > kdy ? P.spoj(r, s) : P.spoj(s, r); kdy = Math.max(u.kdy, kdy); pozn = 'spojeno s tím, co už v prohlížeči bylo'; }
    }
    if (!await db.pis(A.klicMista(m), { rada: r, vyska: m.vyska, kdy, misto: m })) { Dialog.chyba('Prohlížeč data neuložil, nejspíš mu došlo místo nebo je v anonymním režimu.'); return; }
    if (x.doplnek) { await db.pis('doplnek:' + A.klicMista(m), { model: null, rada: x.doplnek.rada, vel: P.DOPLNIT.filter(v => x.doplnek.rada[v]), zbyva: {}, kdy: x.doplnek.kdy, nazev: m.nazev, misto: m }); pozn = 'včetně odhadů z modelu'; }
    else if (m.typ === 'soubor') await db.pis('doplnek:' + A.klicMista(m), null);
    rad.push([m.nazev, souhrn(r), pozn]); prvni = prvni || m;
  }
  hlaska = { nacteno: rad }; stav.pohled = 'data'; await A.otevri(prvni);
}

/* ---------- stahování z modelu ---------- */
/* stáhne úseky jeden po druhém; minutový limit přečká, jiná chyba skončí výjimkou (co se stihlo, už uložil „hotovo“) */
async function stahniUseky(us, m, t, prom, hotovo) {
  const pis = x => { t.text = x; const e = $('dBeh'); if (e) e.textContent = x; };
  for (let i = 0; i < us.length && !t.stop; i++) {
    let [od, doo] = us[i]; if (doo === hotove()) doo = A.dnes();
    for (let pokus = 0; ; pokus++) {
      pis(`Stahuju ${i + 1}. část z ${us.length}: ${datum(od)} – ${datum(doo)}`);
      try {
        const j = await A.dotazModel(m, od, doo, prom), n = P.zOpenMeteo(j); if (!n.n) break;
        if (!await hotovo(n, j)) throw new Error('Prohlížeč data neuložil, nejspíš mu došlo místo nebo je v anonymním režimu.');
        break;
      } catch (e) {
        if (!e.minuta || pokus >= 4) throw e;
        for (let s = 65; s > 0 && !t.stop; s--) { pis(`Open-Meteo pustí jen omezené množství dat za minutu. Pokračuju za ${s} s.`); await spi(1000); }
        if (t.stop) break;
      }
    }
  }
}
/* doplnění děr stanice z modelu; záznam = { model: stažená surová data, rada: přepočtené hodnoty, vel, zbyva, kdy } */
const PROM_D = { T: 'temperature_2m_mean', TX: 'temperature_2m_max', TN: 'temperature_2m_min', R: 'precipitation_sum', G: 'wind_gusts_10m_max' };
const klicD = () => 'doplnek:' + A.klicMista(stav.misto);
async function doplnZModelu(vel) {
  if (beh || !vel.length) return; const m = stav.misto, kl = A.klicMista(m), k = klicD(), t = beh = { text: '', stop: false }, r = A.Rz, M0 = A.M0, konec = hotove();
  const u = await db.cti(k); let mod = u && u.model || null, chyba = [], vys = null;
  const zapis = () => { vys = P.doplnek(r, mod, vel, konec); return db.pis(k, { model: mod, rada: vys.rada, vel, zbyva: vys.zbyva, kdy: A.dnes(), nazev: M0.nazev, misto: m }); };
  A.kresli(1);
  try {
    await stahniUseky(P.usekyModelu(r, mod, vel, konec), { lat: M0.lat, lon: M0.lon }, t, vel.map(v => PROM_D[v]).join(','), n => { mod = mod ? P.spoj(mod, n) : n; return zapis(); });
    if (t.stop) chyba = ['Stahování jste zrušili. Co se stihlo, je uložené.']; if (mod) await zapis();
  } catch (e) { chyba = [e.message, 'Co se stihlo, je uložené.']; }
  const soucet = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
  hlaska = { text: [...chyba, ...(vys ? [`Odhadem z modelu doplněno: ${mn(soucet(vys.pocet), 'hodnota', 'hodnoty', 'hodnot')}.`, soucet(vys.zbyva) ? `Bez hodnoty zůstává: ${mn(soucet(vys.zbyva), 'hodnota', 'hodnoty', 'hodnot')}.` : 'Ve vybraných veličinách od roku 1940 teď nic nechybí.'] : [])], zle: !!chyba.length || !!(vys && soucet(vys.zbyva)) };
  beh = null; stav.bezDoplnku = (stav.bezDoplnku || []).filter(x => x !== kl); A.uloz();
  if (A.klicMista(stav.misto) === kl) await A.otevri(m);
}
const spi = ms => new Promise(ok => setTimeout(ok, ms));
async function stahni(a, b) {
  if (beh) return; const m = stav.misto, k = A.klicMista(m), t = beh = { text: '', stop: false };
  const konec = Math.min(b, hotove()); let u = await db.cti(k), r = u ? u.rada : A.R, stazeno = 0;
  const us = P.chybejici(r, a, konec, MODEL, 30), pred = P.chybejici(r, a, konec, MODEL).reduce((s, q) => s + q[1] - q[0] + 1, 0);
  A.kresli(1);
  try {
    await stahniUseky(us, m, t, '', (n, j) => { r = P.spoj(r, n); m.vyska = j.elevation; return db.pis(k, { rada: r, vyska: j.elevation, kdy: A.dnes(), misto: A.popisModelu(m) }); });
    zprava(t.stop ? 'Stahování jste zrušili. Co se stihlo, je uložené.' : '');
  } catch (e) { zprava([e.message, 'Co se stihlo, je uložené.']); }
  function zprava(chyba) {
    const zb = P.chybejici(r, a, konec, MODEL).reduce((s, q) => s + q[1] - q[0] + 1, 0); stazeno = pred - zb;
    rekni([].concat(chyba, `Doplněno: ${dnuT(stazeno)}.`, zb ? (chyba.length ? `Ve vybraných letech ještě chybí: ${dnuT(zb)}.` : `Server nemá úplná data pro ${dnuT(zb)}. Jsou vypsané níž.`) : 'Ve vybraných letech teď nechybí ani jeden den.').filter(Boolean), !!chyba.length || !!zb);
  }
  beh = null;
  if (A.klicMista(stav.misto) === k) { const z = hlaska; await A.otevri(m); hlaska = z; }
}

/* ---------- pohled ---------- */
const SKUPINY = [[['T', 'TX', 'TN'], 'Teploty', 'typická chyba měsíčního průměru je 0,2 až 0,3 °C v nížině a 0,4 až 0,8 °C na horách', true], [['G'], 'Nárazy větru', 'jen hrubý odhad, den se liší asi o 6 km/h', false], [['R'], 'Srážky', 'jen hrubý odhad, měsíční úhrn se typicky liší o pětinu až třetinu, někdy i víc', false]];
function panelDoplneni(R, maD) {
  const d = P.diryKDoplneni(R, P.DOPLNIT, hotove()), kl = A.klicMista(stav.misto), vyp = (stav.bezDoplnku || []).includes(kl);
  const kolik = ks => { const s = new Set(); for (const k of ks) for (const [a, b] of d[k] || []) for (let i = a; i <= b; i++) s.add(i); return s.size; };
  const ra = SKUPINY.map(([ks, n, ch, vych], i) => { const c = kolik(ks); return `<label style="align-items:flex-start;line-height:1.5"><input type="checkbox" data-sk="${i}"${c ? '' : ' disabled'}${c && (volba ? volba[i] : maD ? ks.some(k => A.R.dopl && A.R.dopl[k]) : vych) ? ' checked' : ''} style="margin-top:4px"><span><b style="color:var(--text)">${n}</b>: <span>${c ? `chybí ${dnuT(c)}` : 'nic nechybí'}</span>${c ? `<br><span>${ch}</span>` : ''}</span></label>`; }).join('');
  return panel('Doplnit chybějící data', `Co stanice nenaměřila nebo ČHMÚ nezveřejnil, jde od roku 1940 odhadnout z modelu ERA5. Stránka model stáhne a přepočte ho podle dnů kolem díry, kdy stanice měřila. Odhady se drží zvlášť od měření, jdou kdykoli vypnout a do rekordů se nepočítají.`,
    `<div style="display:grid;gap:8px" class="ovl">${ra}</div><div class="ovl" style="margin-top:10px"><button class="tl" id="dDopln">🩹 Doplnit vybrané z modelu</button><span id="dMa" class="ovl" ${maD || vyp ? '' : 'hidden'}><label><input type="checkbox" id="dZap"${vyp ? '' : ' checked'}> Používat odhady ve statistikách</label><button class="tl" id="dOdeber">✖ Smazat odhady</button></span></div>
    <p class="pod" style="margin:10px 0 0"><span>Sluneční svit ani výšku sněhu takhle doplnit nejde: slunce má model v Praze o 59 % víc než stanice a výšku sněhu stránka z modelu nemá.</span> ${A.M0.soubor ? '' : `<span>Měření je součástí webu ve stavu k ${datum(P.zIso(A.CHMU.stazeno))}.</span>`}</p>`);
}
function oziveniDoplneni() {
  if (!$('dDopln')) return; const pol = [...document.querySelectorAll('#pohled [data-sk]')], vyber_ = () => [].concat(...pol.filter(x => x.checked).map(x => SKUPINY[+x.dataset.sk][0])), kl = A.klicMista(stav.misto);
  const obnov = () => { $('dDopln').disabled = !vyber_().length; }; pol.forEach(x => { x.onchange = () => { volba = pol.map(y => y.checked); obnov(); }; }); obnov();
  $('dDopln').onclick = () => { hlaska = null; doplnZModelu(vyber_()); };
  $('dZap').onchange = e => { const l = (stav.bezDoplnku || []).filter(x => x !== kl); if (!e.target.checked) l.push(kl); stav.bezDoplnku = l; hlaska = null; A.uloz(); A.otevri(stav.misto); };
  $('dOdeber').onclick = async () => { if (!await Dialog.potvrd('Smazat odhady z modelu u této stanice? Měření zůstane.')) return; await db.pis(klicD(), null); stav.bezDoplnku = (stav.bezDoplnku || []).filter(x => x !== kl); hlaska = null; A.uloz(); A.otevri(stav.misto); };
}
function pohled() {
  const R = A.Rz, M0 = A.M0, u = P.uplnost(R), dop = A.R.dopl || {}, dopN = {}, n = P.dnySDirou(u), diry = P.seznamDer(u), o = [], kon = R.od + R.n - 1, kl = A.klicMista(stav.misto), ted = rokZ(A.dnes());
  if (rozKlic !== kl) { roz = [rokZ(R.od), ted]; rozKlic = kl; vse = false; volba = null; }
  if (hlaska) o.push(hlaska.nacteno ? `<div class="hlaska" role="status">${hlaska.nacteno.map(q => `<p><b>${esc(q[0])}</b> <span>načteno ze souboru</span>: <span>${q[1]}</span>${q[2] ? ` · <span>${q[2]}</span>` : ''}</p>`).join('')}</div>` : `<div class="hlaska${hlaska.zle ? ' zle' : ''}" role="status">${hlaska.text.map(x => `<p>${esc(x)}</p>`).join('')}</div>`);
  for (const k in dop) dopN[k] = dop[k].reduce((a, b) => a + b, 0); const maD = Object.keys(dopN).length > 0;
  /* verdikt */
  const sd = u.filter(q => q.chybi);
  const ver = n && sd.length < u.length ? `⚠️ <span>Díry mají jen některé veličiny:</span> ${sd.map(q => `<span>${NAZVY[q.v]}</span> (<span>${dnuT(q.chybi)}</span>)`).join(', ')}. <span>U ostatních nechybí ani jeden den.</span>` : n ? `⚠️ <span>V řadě jsou díry: aspoň jedna veličina chybí celkem ${dnuT(n)} z ${f(R.n, 0)}.</span>` : `✅ <span>Řada je bez děr. Od začátku měření každé veličiny do ${datum(kon)} nechybí ani jeden den.</span>`;
  const zbyva = jeModel() && kon < A.dnes() - 1 ? `<p class="pod"><span>Poslední uložený den je ${datum(kon)}.</span> <span>Model má zpoždění asi 5 dní, novější dny se doplní samy při dalším otevření.</span></p>` : '';
  o.push(panel('Co je v datech', '', `<p class="verdikt">${ver}</p>${zbyva}${tab(['Veličina', 'Od', 'Do', 'Dní celkem', 'Chybí dní', ...(maD ? ['Odhad z modelu'] : []), 'Úplnost', 'Nejdelší díra'], u.map(q => tr([NAZVY[q.v], datum(q.od), datum(q.do), f(q.dni, 0), f(q.chybi, 0), ...(maD ? [dopN[q.v] ? dnuT(dopN[q.v]) : '–'] : []), q.chybi ? `${f(Math.min(99.99, 100 * (1 - q.chybi / q.dni)), 2)} %` : '100 %', q.nej ? dnuT(q.nej) : '–'])))}
    <div class="ovl" style="margin-top:10px"><button class="tl" id="dUloz">💾 Uložit do JSON</button><button class="tl" id="dNacti">📂 Načíst z JSON</button>${jeModel() && n && !beh ? '<button class="tl" id="dDiry">🩹 Doplnit chybějící dny</button>' : ''}</div>`));
  /* stahování */
  if (beh) o.push(panel('Stahuju data', '', `<p class="verdikt" id="dBeh" role="status">${esc(beh.text)}</p><button class="tl" id="dStop">⏹ Zrušit</button>`));
  else if (jeModel()) {
    const op = s => A.roky(PRVNI, ted).map(r => `<option${r === s ? ' selected' : ''}>${r}</option>`).join('');
    o.push(panel('Stáhnout roky', 'Stáhnou se jen dny, které v prohlížeči nemáte. Open-Meteo zdarma pustí asi 2 až 3 celé řady za hodinu a 5 za den, proto se vyplatí hotová data uložit do JSON.', `<div class="ovl"><label>Od roku <select class="vstup" id="dOd">${op(roz[0])}</select></label><label>Do roku <select class="vstup" id="dDo">${op(roz[1])}</select></label><button class="tl" id="dStahni">⬇ Stáhnout chybějící</button><span id="dKolik" class="pod" style="font-size:.84rem;color:var(--text-muted)"></span></div>`));
  } else o.push(panelDoplneni(R, maD));
  /* mřížka a seznam děr */
  o.push(panel('Úplnost po letech', 'Prázdné místo znamená, že se veličina v tom roce neměřila. Kliknutím otevřete rok.', '<div id="g1"></div>'));
  if (diry.length) { const l = vse ? diry : [...diry].sort((a, b) => b.n - a.n || a.od - b.od).slice(0, 30); o.push(panel('Které dny chybí', vse || diry.length <= 30 ? '' : `Nejdelších 30 děr z ${f(diry.length, 0)}.`, tab(['Od', 'Do', 'Dní', 'Co chybí'], l.map(q => `<tr><td>${datum(q.od)}</td><td>${datum(q.od + q.n - 1)}</td><td>${f(q.n, 0)}</td><td class="slova">${q.v.map(v => `<span>${NAZVY[v]}</span>`).join(', ')}</td></tr>`), 'udalosti') + (diry.length > 30 && !vse ? '<button class="tl" id="dVse" style="margin-top:8px">Zobrazit všechny podle data</button>' : ''))); }
  o.push('<section class="panel" id="dUlozena"></section>');
  $('pohled').innerHTML = o.join('');
  /* mřížka: podíl chybějících dnů roku */
  const rk = A.roky(rokZ(R.od), rokZ(kon)), mr = (i, j) => { const q = u[j], r = rk[i]; return r < rokZ(q.od) || r > rokZ(q.do) ? NaN : q.roky[r] || 0; }, doplR = {};
  for (const k in dop) { const z = doplR[k] = {}; for (let i = 0; i < dop[k].length; i++) if (dop[k][i]) { const y = rokZ(A.R.od + i); z[y] = (z[y] || 0) + 1; } }
  const zbyR = (i, j) => { const h = mr(i, j), e = (doplR[u[j].v] || {})[rk[i]] || 0; return h > 0 && e >= h ? -1 : h > 0 ? h - e : h; };
  G.mrizka($('g1'), { roky: rk, nazvy: u.map(q => NAZVY[q.v]), okraj: 134, hodnota: zbyR, barva: h => h === -1 ? 'var(--g-z1)' : h === 0 ? 'var(--g-z3)' : h <= 30 ? 'var(--g-su2)' : 'var(--g-t4)', popis: 'Úplnost veličin po letech',
    legenda: [['plocha', 'var(--g-z3)', 'nic nechybí'], ...(maD ? [['plocha', 'var(--g-z1)', 'díry doplněné odhadem']] : []), ['plocha', 'var(--g-su2)', 'chybí 1 až 30 dní'], ['plocha', 'var(--g-t4)', 'chybí víc než 30 dní']],
    tip: (i, j) => { const h = mr(i, j); return [String(rk[i]), [[null, NAZVY[u[j].v], h !== h ? 'neměří se' : h ? `chybí ${dnuT(h)}` : 'nic nechybí'], ...((doplR[u[j].v] || {})[rk[i]] ? [[null, 'odhad z modelu', dnuT(doplR[u[j].v][rk[i]])]] : [])]]; }, klik: i => { hlaska = null; A.jdi('rok', { rok: rk[i] }); } });
  /* tlačítka */
  $('dUloz').onclick = ulozAktualni; $('dNacti').onclick = vyber;
  if ($('dVse')) $('dVse').onclick = () => { vse = true; A.kresli(1); };
  if ($('dDiry')) $('dDiry').onclick = () => stahni(R.od, kon);
  if ($('dStop')) $('dStop').onclick = () => { beh.stop = true; $('dStop').disabled = true; };
  if ($('dOd')) {
    const rozsah = () => [P.denZ(roz[0], 1, 1), P.denZ(roz[1], 12, 31)];
    const kolik = () => { const ok = roz[0] <= roz[1], [a, b] = rozsah(), x = ok ? P.chybejici(R, a, Math.min(b, hotove()), MODEL).reduce((s, q) => s + q[1] - q[0] + 1, 0) : 0; $('dKolik').textContent = !ok ? 'Začátek je až po konci.' : x ? `Ve vybraných letech chybí ${dnuT(x)}.` : 'Ve vybraných letech nic nechybí.'; $('dStahni').disabled = !x; };
    $('dOd').onchange = e => { roz[0] = +e.target.value; kolik(); }; $('dDo').onchange = e => { roz[1] = +e.target.value; kolik(); };
    $('dStahni').onclick = () => { hlaska = null; stahni(...rozsah()); }; kolik();
  }
  oziveniDoplneni();
  ulozena();
}
async function ulozena() {
  const cele = await db.vse(), v = mista(cele), dk = cele.filter(q => q[0].startsWith('doplnek:') && !q[0].startsWith('doplnek:soubor:')), el = $('dUlozena'); if (!el) return;
  el.innerHTML = `<h3>Uložená místa v tomto prohlížeči</h3><p class="pod">${v.length ? 'Zůstanou tu, dokud nesmažete data prohlížeče. Záloha je soubor JSON.' : 'Zatím tu nic není. Stanice ČHMÚ jsou součástí webu, ukládají se sem jen místa z modelu a data načtená ze souboru.'}</p>` + (v.length ? tab(['Místo', 'Zdroj', 'Od', 'Do', 'Dní s dírou', 'Stav k', ''], v.map(([k, u], i) => { const r = u.rada, m = u.misto && u.misto.typ === 'soubor'; return tr([`<span data-i18n="ne">${esc(nazevZ(k, u))}</span>`, m ? 'stanice ze souboru' : 'model ERA5', datum(r.od), datum(r.od + r.n - 1), f(P.dnySDirou(P.uplnost(m ? r : bezSlunce(r))), 0), datum(u.kdy), `<button class="tl" data-u="o" data-i="${i}">Otevřít</button><button class="tl" data-u="j" data-i="${i}" title="Uložit místo do souboru JSON">💾 JSON</button><button class="tl" data-u="s" data-i="${i}" title="Smazat z prohlížeče" aria-label="Smazat z prohlížeče">✖</button>`]); })) + (v.length > 1 ? '<div class="ovl" style="margin-top:10px"><button class="tl" id="dUlozVse">💾 Uložit všechna místa do jednoho JSON</button></div>' : '') : '');
  if (dk.length) el.insertAdjacentHTML('beforeend', `<p class="pod" style="margin:10px 0 0"><span>Odhady z modelu jsou uložené u stanic:</span> ${dk.map(([k, u]) => `<button class="odkaz" data-st="${esc(k.slice(8))}" data-i18n="ne">${esc(u.nazev)}</button>`).join(', ')}.</p>`);
  if ($('dUlozVse')) $('dUlozVse').onclick = ulozVse;
  el.onclick = async e => {
    const st = e.target.closest('[data-st]'); if (st) { hlaska = null; A.otevri({ typ: 'stanice', id: st.dataset.st }); return; }
    const b = e.target.closest('[data-u]'); if (!b) return; const [k, u] = v[+b.dataset.i], m = mistoZ(k, u), t = b.dataset.u;
    if (t === 'o') { hlaska = null; A.otevri(m); }
    else if (t === 'j') stahniSoubor([zaznam(m, u.rada, u.kdy, dopZ(cele, k))], jmeno(nazevZ(k, u), u.rada));
    else if (await Dialog.potvrd(`Smazat uložená data místa ${nazevZ(k, u)}? Pokud je nemáte v JSON, budou se muset stáhnout znovu.`)) {
      await db.pis(k, null); await db.pis('doplnek:' + k, null); stav.mista = stav.mista.filter(x => A.klicMista(x) !== k); hlaska = null; A.uloz();
      if (A.klicMista(stav.misto) === k) { A.otevri({ typ: 'stanice', id: '11518' }); } else ulozena();
    }
  };
}
return { pohled, zapomen: () => { hlaska = null; }, vyber, nactiSoubor, ulozAktualni, ulozVse, stahni, doplnZModelu };
};
