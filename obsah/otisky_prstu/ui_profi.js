/* Otisky prstů – ovládání: postup ACE-V se slepým ověřením, karta deseti otisků, kurz, výsledky a protokol. Připojí se z ui.js. */
(function () {
  'use strict';
  const PO = OTISKY_POSTUP, KA = OTISKY_KARTA, KU = OTISKY_KURZ;
  /* karta se skládá za běhu: stopa se ukáže hned, prsty se doplňují, jak dorůstají */
  function karta(z, ukol, hlas) {
    const p = KA.plan(z), otisky = p.prsty.map(() => null), mala = { prsty: p.prsty, K: p.K }; let u = null, n = 0, spadlo = false;
    const st = ukol('kartaStopa', p, true), slibi = p.prsty.map((_, i) => ukol('kartaOtisk', { p: mala, i }).then(O => { otisky[i] = O; n++; if (u) u.hotovych = n; if (u && u.zmena) u.zmena(i); }));
    slibi.forEach(s => s.catch(e => { if (e.message === 'zruseno') return; console.error(e); if (u && !u.chyba) { u.chyba = true; if (u.zmena) u.zmena(-2); } else if (!u) spadlo = true; })); if (hlas) hlas(1, 11);
    return st.then(s => { u = KA.slozit(p, s, otisky); u.hotovych = n; u.chyba = spadlo; u.vse = Promise.all(slibi); u.vse.catch(() => {}); return u; });
  }

  function pripoj(A) {
    const { $, S, K, C, okA, okB, MODUL, NAZVY, UROVNE, ZAVERY, STAVY, tl, verdikt } = A, B = K.BARVY, ABC = 'ABC';
    const pt = (akce, text, tr, dalsi) => `<button type="button" class="tl${tr || ''}" data-profi="${akce}"${dalsi || ''}>${text}</button>`, vol = a => ` aria-pressed="${!!a}"`, vyp = a => a ? ' disabled' : '';
    const dosah = P => Math.max(6, 11 / P.z), datum = t => { const d = t ? new Date(t + 'T12:00:00') : new Date(); return window.I18N && I18N.datum ? I18N.datum(d) : d.toLocaleDateString('cs-CZ'); };

    /* ================= postup ACE-V ================= */
    const TRIDY = { dost: 'upotřebitelná', castecne: 'částečně upotřebitelná', malo: 'neupotřebitelná' }, TR = { dost: 'Aspoň 10 jistých znaků', castecne: '7 až 9 znaků', malo: 'Méně než 7 znaků' }; let jisty = true;
    const kroky = (i, over) => `<ol class="kroky">${['Rozbor', 'Porovnání', 'Vyhodnocení', 'Ověření'].map((t, j) => `<li class="${j < i ? 'hot' : j === i ? 'ted' : ''}">${t}</li>`).join('')}</ol>${over ? '<p class="slabe"><b>Slepé ověření.</b> <span>Původní závěr se tu neukazuje. Pracujte, jako by stopu před vámi nikdo neviděl.</span></p>' : ''}`;
    MODUL.acev = {
      prazdna: u => PO.prazdna(u),
      ukaz(u) { S.zapeceteno = null; S.srovnani = null; if (!S.kod) S.kdoCeka = false; A.dve(false); okA.nastav(u.stopa); const z = zamceny(u); if (z) { S.odp = PO.zeZamku(u, z); S.obnoveno = true; A.dve(true); okB.nastav(u.kandidati[0].otisk); } else S.obnoveno = false; if (u.otoceni) okA.pootoc(u.otoceni); $('cvA').classList.add('miri'); $('cvB').classList.add('miri'); A.panel(); $('panel').scrollTop = 0; },
      klikA(x, y) { if (S.vys || S.kdoCeka || S.zapeceteno) return; A.zmena(o => PO.klepniStopa(o, x, y, dosah(okA), jisty)); },
      klikB(x, y) { if (S.vys) return; if (S.odp.roz === null) { Dialog.info('Nejdřív klepněte na značku ve stopě.'); return; } A.zmena(o => PO.klepniOtisk(o, x, y)); },
      kandidat(i) { S.odp.kand = i; S.odp.roz = null; okB.nastav(S.uloha.kandidati[i].otisk); A.obnov(); },
      enter() { if (S.vys) { if (!S.kod) A.nove(); } else if (S.odp && S.odp.faze === 'A') akce({ profi: 'uzavrit' }); },
      vrstva(x, p, kde) {
        const o = S.odp, u = S.uloha, V = S.vys, i = o.kand; if (!o) return; if (V) K.skody(x, kde === 'a' ? u.stopa : u.kandidati[i].otisk, p);
        if (kde === 'a') {
          const cis = new Map(o.dv[i].map((d, j) => [d.z, j + 1])), ne = new Set(o.ne[i].map(d => d.z));
          o.zn.forEach((z, j) => { const s = V && V.zn[j].stav, b = V ? (s === 'ok' ? B.ok : s === 'sporny' ? B.nahoda : B.spatne) : z.d ? B.nahoda : z.j ? B.moje : B.chybi, t = V ? (s === 'ok' ? '✓' : s === 'sporny' ? '~' : '✗') : o.faze === 'A' ? (z.j ? '' : '?') : ne.has(j) ? '✗' : cis.has(j) ? cis.get(j) : ''; K.znacka(x, ...p(z.x, z.y), b, t, o.roz === j ? 1.35 : 1, !z.j || !!z.d); });
          if (V) { const ma = new Set(V.zn.map(z => z.id)); u.stopa.markanty.forEach(m => { if (m.citelny && !ma.has(m.id)) K.znacka(x, ...p(m.x, m.y), B.chybi, '', 0.8, true); }); }
        } else o.dv[i].forEach((d, j) => { const s = V && V.zavery[i].dvojice[j].stav, b = V ? (s === 'ok' ? B.ok : s === 'nahoda' || s === 'vada' ? B.nahoda : B.spatne) : o.zn[d.z].d ? B.nahoda : B.moje; K.znacka(x, ...p(d.b.x, d.b.y), b, (j + 1) + (V ? (s === 'ok' ? ' ✓' : s === 'nahoda' ? ' ?' : s === 'vada' ? ' ~' : ' ✗') : ''), 1, !!o.zn[d.z].d); });
      },
      panel(u) {
        const o = S.odp, V = S.vys, over = !!S.kod; if (S.kdoCeka) return kdo(); if (S.zapeceteno) return zapeceteno();
        if (o.faze === 'A') {
          const j = o.zn.filter(z => z.j).length; return `${kroky(0, over)}<h2>Rozeberte jen stopu</h2><p class="slabe">Označte markanty, které vidíte. Kontrolní otisky se otevřou, až rozbor uzavřete. Potom už značky z rozboru nepůjde změnit.</p>
<div class="volby">${pt('jisty', 'Jistý markant', '', vol(jisty))}${pt('nejisty', 'Nejistý markant', '', vol(!jisty))}</div><p>Jistých: <b>${j}</b>, nejistých: <b>${o.zn.length - j}</b></p>${A.zpetZnovu()}<h3>K čemu stopa stačí?</h3><div class="volby jedna">${PO.TRIDY.map(t => pt('trida', `<b>${TRIDY[t]}</b><br><span class="slabe">${TR[t]}</span>`, '', vol(o.trida === t) + ` data-v="${t}"`)).join('')}</div>${pt('uzavrit', 'Uzavřít rozbor a otevřít otisky', ' hlavni-tl', vyp(!PO.lzeUzavrit(o)))}`;
        }
        const dopl = o.zn.filter(z => z.d).length; let h = (S.obnoveno && !V ? '<p class="slabe"><b>Rozbor už byl uzavřený.</b> <span>Stránka ho načetla tak, jak jste ho zamkli. Změnit nejde.</span></p>' : '') + kroky(V ? (over ? 4 : 2.5) : o.zaver.every(Boolean) ? 2 : 1, over && !V);
        if (!V) {
          h += `<h2>Porovnejte stopu s otisky</h2><p class="slabe">${o.roz === null ? 'Klepněte na značku ve stopě. Klepnutím vedle přidáte novou, ta se zapíše jako doplněná až po otevření otisků.' : `Teď klepněte na tentýž markant v otisku ${ABC[o.kand]}, nebo zapište, že tam není.`}</p>`;
          if (o.roz !== null) h += `<div class="radek">${pt('nesedi', 'Tady to nesedí')}${o.zn[o.roz].d ? pt('zrusZn', 'Zrušit doplněnou značku') : ''}${pt('nevybrat', 'Zrušit výběr')}</div>`;
          h += `<p class="slabe"><span>Značky z rozboru: ${o.zn.length - dopl}</span>, <span>doplněné: ${dopl}</span></p>`;
        } else {
          const r = V.jistych ? Math.round(100 * V.jistychOk / V.jistych) : 0;
          h += verdikt(V.body >= 80 ? 'dobre' : V.body >= 45 ? 'napul' : 'spatne', `Výsledek ${V.body} %`, `<span>Rozbor: z jistých značek bylo správně ${V.jistychOk} z ${V.jistych}, nalezené čitelné markanty ${V.nalezeno} z ${V.celkem}.</span><span class="slabe">${V.tridaOk ? 'Upotřebitelnost stopy jste odhadli správně.' : `Stopa je ve skutečnosti <b>${TRIDY[u.trida]}</b>.`}</span>${V.doplnenych ? `<span class="slabe">Doplněné až po pohledu na otisky: ${V.doplnenych}. Takové značky mají menší váhu, protože je mohl ovlivnit kontrolní otisk.</span>` : '<span class="slabe">Po otevření otisků jste nic nedoplnili.</span>'}`);
          if (S.srovnani) h += srovnani();
        }
        u.kandidati.forEach((k, i) => {
          const v = V && V.zavery[i], ne = o.ne[i]; h += `<div class="karta${o.kand === i ? ' akt' : ''}"><div class="hl"><button type="button" class="tl" data-kand="${i}"${vol(o.kand === i)}>Kontrolní otisk ${ABC[i]}</button><span class="slabe">Dvojice: ${o.dv[i].length}</span></div>`;
          if (!V) {
            if (o.kand === i) { if (o.dv[i].length) h += `<div class="dvojice">${o.dv[i].map((d, j) => pt('smazDv', `${j + 1} ✕`, '', ` data-v="${j}" title="Smazat dvojici"`)).join('')}</div>`; h += ne.map((q, j) => `<div class="radek"><span class="slabe">Rozdíl ${j + 1}</span>${pt('vysvetli', q.v ? 'vysvětlitelný' : 'nevysvětlený', '', ` data-v="${j}"${vol(q.v)}`)}${pt('smazNe', '✕', '', ` data-v="${j}" title="Smazat rozdíl" aria-label="Smazat rozdíl"`)}</div>`).join(''); }
            h += `<div class="zavery">${Object.keys(ZAVERY).map(z => pt('zaver', ZAVERY[z], '', ` data-v="${z}" data-ki="${i}"${vol(o.zaver[i] === z)}`)).join('')}</div>`; if (o.zaver[i] === 'shoda' && ne.some(q => !q.v)) h += '<p class="slabe">Máte tu nevysvětlený rozdíl. Dokud ho nevysvětlíte, shoda podložená není.</p>';
          } else {
            const q = STAVY[v.stav]; h += verdikt(q[0], q[1], `<b>${k.stejny ? 'Stejný prst' : 'Jiný prst'}</b><span><span>Váš závěr:</span> <span>${ZAVERY[v.zaver]}</span>${v.spravne !== v.zaver ? `. <span>Správně měl být:</span> <span>${ZAVERY[v.spravne]}</span>` : ''}</span><span class="slabe">${A.proc(u, i, v)}</span>${k.stejny && ne.some(q => !q.v) ? '<span class="slabe">Rozdíl, který jste nechali nevysvětlený, vysvětlení má: jinou část kůže, přítlak, protažení nebo poranění.</span>' : ''}${k.stejny && u.starsi ? '<span class="slabe">Otisk je z doby před poraněním. Místo jizvy v něm proto není; takový rozdíl je vysvětlitelný.</span>' : ''}`);
          } h += '</div>';
        });
        if (!V) h += A.zpetZnovu() + (over ? pt('dokonci', 'Dokončit ověření', ' hlavni-tl', vyp(!o.zaver.every(Boolean))) : `${pt('zapecet', 'Zapečetit k ověření', ' hlavni-tl', vyp(!o.zaver.every(Boolean)))}<div class="radek">${pt('hned', 'Vyhodnotit hned', '', vyp(!o.zaver.every(Boolean)))}${pt('protokol', 'Protokol…', '', vyp(!o.zaver.every(Boolean)))}</div><p class="slabe">Zapečetěný závěr se neukáže ani vám. Vyhodnotí se, až stopu někdo nezávisle posoudí znovu.</p>`);
        else h += A.klicSkod(u.stopa, u.kandidati[o.kand].otisk) + `<div class="radek">${pt('protokol', 'Protokol…')}${over ? '' : tl('dalsi', 'Další zadání', ' hlavni-tl') + tl('znovaStejne', 'Zkusit znovu')}</div>`;
        return h;
      }
    };
    const zamceny = u => A.ulozeno.rozbory.find(z => z.k === PO.klicRozboru(u)), odemkni = (U, u) => { const k = PO.klicRozboru(u); U.rozbory = U.rozbory.filter(z => z.k !== k); };
    function vyhodnotAcev() { const u = S.uloha, o = S.odp; if (S.vys || !o.zaver.every(Boolean)) return false; o.roz = null; S.vys = PO.vyhodnot(u, o); S.obnoveno = false; if (zamceny(u)) A.uprav(U => odemkni(U, u)); return true; }
    /* uzavřený rozbor se hned zapíše; když ho mezitím zamklo druhé okno, platí ten první */
    function zamkni() { const u = S.uloha, o = S.odp, k = PO.klicRozboru(u); let z = null; A.uprav(U => { z = U.rozbory.find(q => q.k === k); if (!z) U.rozbory = U.rozbory.concat(PO.zamek(u, o)).slice(-20); }); if (z) prevezmi(z); else { PO.uzavri(o); S.obnoveno = false; } }
    function prevezmi(z) { S.odp = PO.zeZamku(S.uloha, z); S.obnoveno = true; }
    function otevriOtisky() { S.zpet = []; S.znovu = []; A.dve(true); okB.nastav(S.uloha.kandidati[S.odp.kand].otisk); A.obnov(); $('panel').scrollTop = 0; }
    function zmenaJinde() { const u = S.uloha; if (u && u.druh === 'acev' && !S.vys && !S.zapeceteno && S.odp.faze === 'A') { const z = zamceny(u); if (z) { prevezmi(z); otevriOtisky(); } } if (u && !S.kod && !S.zapeceteno && !S.vys && zapecetene(S.rezim, S.uroven, S.seed)) A.zadani(S.rezim, S.uroven, S.seed); }
    const zapecetene = (d, u, s) => (d === 'acev' || d === 'porovnani') && A.ulozeno.overeni.some(z => z.u === u && z.s === s);

    /* ---------- slepé ověření ----------
       Do ulozeno.overeni jde první závěr v původním pořadí otisků. Ukáže se až s druhým závěrem, do té doby o něm stránka nikde nic nevypíše. */
    function zapecet() {
      const u = S.uloha, o = S.odp, v = PO.vyhodnot(u, o), kod = PO.kod(u.uroven, u.seed);
      A.uprav(U => { odemkni(U, u); if (!U.overeni.some(q => q.k === kod)) U.overeni = U.overeni.concat({ k: kod, u: u.uroven, s: u.seed, t: A.dnes(), po: U.pocitadlo, znovu: S.opakovane ? 1 : 0, p: PO.zapecet(kod, { zaver: o.zaver, b: v.body, x: PO.podrobnosti(v) }) }).slice(-20); }); S.opakovane = false; ukazPecet(u.uroven, u.seed);
    }
    /* stopa i otisky z obrazovky zmizí a s nimi protokol připravený k tisku, ve kterém by první závěr zůstal */
    function ukazPecet(uroven, seed) {
      zahodDokument(); S.zapeceteno = { k: PO.kod(uroven, seed) }; S.uloha = { druh: 'acev', uroven, seed, kandidati: [] }; S.vys = null; S.zpet = []; S.znovu = []; S.odp = { faze: 'A', zn: [], dv: [[]], ne: [[]], zaver: [null], kand: 0, roz: null }; okA.nastav(null); okB.nastav(null); $('kandidati').innerHTML = ''; $('cvA').classList.remove('miri'); A.dve(false); A.panel(); $('panel').scrollTop = 0;
    }
    const cekaSam = z => PO.smimSam(z, A.ulozeno.pocitadlo, A.dnes());
    function zapeceteno() {
      return `${kroky(3)}<h2>Závěr je zapečetěný</h2><p>Teď má stopu posoudit někdo, kdo váš závěr nezná. Dostane ji pootočenou a otisky v jiném pořadí.</p><p><span>Kód ověření:</span> <b data-i18n="ne">${S.zapeceteno.k}</b></p><div class="radek">${pt('predat', 'Předat někomu u tohoto počítače', ' hlavni-tl')}${pt('odkaz', 'Zkopírovat odkaz')}</div>
<p class="slabe">Odkaz váš závěr neobsahuje. Kdo ho otevře na jiném počítači, uvidí po dokončení vyhodnocení své vlastní práce; porovnat oba závěry jde jen v tomto prohlížeči.</p><p class="slabe">Sami sebe můžete ověřit, až uděláte aspoň dvě jiná zadání, nebo zítra. Nezávislého znalce to nenahradí, ale ukáže, jestli byste rozhodli stejně.</p>${tl('dalsi', 'Další zadání')}`;
    }
    function overeni(kod) { const d = PO.zKodu(kod); if (!d) { Dialog.chyba('Kód ověření neplatí'); A.rezim('acev'); return; } S.kurz = false; S.opakovane = false; S.srovnani = null; S.kdoCeka = !!A.ulozeno.overeni.find(z => z.k === kod); S.kdo = 'jiny'; A.zadani('acev', d.uroven, d.seed, kod); }
    function kdo() { const z = A.ulozeno.overeni.find(q => q.k === S.kod), smi = z && cekaSam(z); return `${kroky(0, true)}<h2>Kdo ověřuje?</h2><div class="volby jedna">${pt('kdo', 'Někdo, kdo závěr nezná', '', ' data-v="jiny"')}${pt('kdo', 'Já, s odstupem', '', ' data-v="sam"' + vyp(!smi))}</div>${smi ? '' : '<p class="slabe">Sami sebe můžete ověřit po dvou jiných zadáních nebo další den. Do té doby si odpověď nejspíš pamatujete.</p>'}`; }
    function dokonci() {
      if (!vyhodnotAcev()) return; const u = S.uloha; let z = null; A.uprav(U => { z = U.overeni.find(q => q.k === S.kod); U.overeni = U.overeni.filter(q => q !== z); }); const p = z && PO.odpecet(z.k, z.p);
      if (p) {
        Object.assign(z, p); const s = PO.srovnej(z, u.poradi, S.odp.zaver, u.kandidati.map(k => k.stejny)); S.srovnani = { kdo: S.kdo, s, prvni: z }; A.uprav(U => { U.overeno = U.overeno.concat({ u: z.u, s: z.s, t: A.dnes(), kdo: S.kdo, shod: s.filter(q => q.shoda).length, z: s.length }).slice(-60); });
        const op = S.opakovane; S.opakovane = !!z.znovu; A.zapis({ druh: 'acev', uroven: z.u, seed: z.s }, z.b, z.x); S.opakovane = op;      // teprve teď se započítá první závěr
      } A.obnov(); $('panel').scrollTop = 0;
    }
    function srovnani() {
      const q = S.srovnani, sh = q.s.filter(r => r.shoda).length, dobre = sh === q.s.length;
      return `<div class="verdikt ${dobre ? 'dobre' : 'napul'}"><b class="n">${dobre ? 'Oba závěry se shodují' : 'Závěry se liší'}</b><table class="tab"><thead><tr><th>Otisk</th><th>První závěr</th><th>Ověření</th><th>Pravda</th></tr></thead><tbody>${S.uloha.poradi.map((i, j) => [q.s[i], ABC[j]]).map(([r, p]) => `<tr><td>${p}</td><td>${ZAVERY[r.prvni]}</td><td>${ZAVERY[r.druhy]}</td><td>${r.stejny ? 'Stejný prst' : 'Jiný prst'}</td></tr>`).join('')}</tbody></table><span class="slabe">${dobre ? 'Shoda dvou lidí ještě neznamená správný závěr. Porovnejte ji s pravdou v posledním sloupci.' : 'V praxi se neshoda zapíše a řeší ji společné posouzení, případně nadřízený.'}</span>${q.kdo === 'sam' ? '<span class="slabe">Pro srovnání: když 72 examinátorů posuzovalo po sedmi měsících tytéž otisky, zopakovali 89,1 % svých ztotožnění a 90,1 % vyloučení (Ulery a kol., 2012).</span>' : ''}<span class="slabe">První závěr dostal ${q.prvni.b} %.</span></div>`;
    }
    function seznamOvereni() { $('vysTelo').innerHTML = `<h3>Čekají na slepé ověření</h3>${cekajici() || '<p>Nic nečeká. V postupu ACE-V na konci zvolte „Zapečetit k ověření“.</p>'}${hotova()}`; $('dVys').showModal(); }
    const cekajici = () => A.ulozeno.overeni.length ? `<div class="volby">${A.ulozeno.overeni.map(z => `<button type="button" class="tl" data-kod="${z.k}"><span>Ověřit</span> <span data-i18n="ne">${z.k}</span>, <span>zapečetěno ${datum(z.t)}</span></button>`).join('')}</div><p class="slabe">Váš závěr se tu schválně neukazuje.</p>` : '';
    const hotova = () => { const q = A.ulozeno.overeno; if (!q.length) return ''; const s = k => { const r = q.filter(v => v.kdo === k); return r.length ? `<tr><td>${k === 'jiny' ? 'Ověřil jiný člověk' : 'Ověřil jsem sám'}</td><td>${r.reduce((a, v) => a + v.shod, 0)} / ${r.reduce((a, v) => a + v.z, 0)}</td></tr>` : ''; }; return `<h3>Shoda při ověření</h3><table class="tab"><thead><tr><th>Kdo ověřoval</th><th>Shodných závěrů</th></tr></thead><tbody>${s('jiny')}${s('sam')}</tbody></table>`; };

    /* ================= karta deseti otisků ================= */
    function slozenina(u) {                       // celá karta v jednom obrazu: dvě řady po pěti, každý prst 420 × 560
      const cw = 440, ch = 600, w = cw * 5, h = ch * 2, data = new Uint8ClampedArray(w * h).fill(226);
      u.otisky.forEach((O, n) => { const X = (n % 5) * cw + 10, Y = (n > 4 ? ch : 0) + 34, m = O ? O.meritko : 1; for (let y = 0; y < 560; y++) for (let x = 0; x < 420; x++) { let v = 246; if (O) { const p = y * m * O.w + x * m; v = (O.data[p] + O.data[p + 1] + O.data[p + O.w] + O.data[p + O.w + 1]) / 4; } data[(Y + y) * w + X + x] = v; } });
      return { w, h, meritko: 1, data, karta: true };
    }
    const uvid = i => { const u = S.uloha, o = S.odp; o.kand = i; if (i < 0) okB.nastav(slozenina(u)); else okB.nastav(u.otisky[i]); $('nadB').textContent = i < 0 ? 'Karta' : KA.PRSTY[i]; };
    MODUL.karta = {
      prazdna: () => ({ tip: null, kand: -1, zaver: null }),
      ukaz(u) { A.dve(false); okA.nastav(u.stopa); $('cvA').classList.remove('miri'); $('cvB').classList.remove('miri'); let plan = 0; u.zmena = i => { if (S.uloha !== u) return; const o = S.odp; if (o.tip && o.kand < 0 && !plan) plan = setTimeout(() => { plan = 0; if (S.uloha === u && S.odp.kand < 0) okB.nastav(slozenina(u), true); }, 120); if (o.kand === i) uvid(i); A.panel(); }; A.panel(); $('panel').scrollTop = 0; },
      klikA() { }, klikB(x, y) { const o = S.odp; if (!S.uloha || o.kand >= 0) return; const i = Math.floor(x / 440) + (y > 600 ? 5 : 0); if (x >= 0 && x < 2200 && y >= 0 && y < 1200 && S.uloha.otisky[i]) { uvid(i); A.obnov(); } },
      kandidat(i) { if (i >= 0 && !S.uloha.otisky[i]) return; uvid(i); A.obnov(); }, enter() { if (S.vys) A.nove(); },
      vrstva(x, p, kde) {
        const u = S.uloha, o = S.odp, V = S.vys; if (kde === 'b' && o.kand < 0) { for (let i = 0; i < 10; i++) { const q = p((i % 5) * 440 + 34, (i > 4 ? 600 : 0) + 20); K.stitek(x, String(i + 1), q[0], q[1], V && i === u.kde ? B.ok : B.moje, 12); } return; }
        if (!V || u.kde < 0 || !u.otisky[u.kde]) return; let n = 0; for (const m of u.stopa.markanty) { const q = u.otisky[u.kde].markanty[m.id]; if (!m.citelny || !q.citelny) continue; n++; if (kde === 'a') K.znacka(x, ...p(m.x, m.y), B.ok, n); else if (o.kand === u.kde) K.znacka(x, ...p(q.x, q.y), B.ok, n); }
      },
      panel(u) {
        const o = S.odp, V = S.vys;
        if (!o.tip) return `<h2>Z které ruky stopa nejspíš je?</h2><p class="slabe">Zatím vidíte jen stopu. Rozhodněte podle vzoru, kartu dostanete hned potom.</p><div class="volby jedna">${pt('tip', 'Spíš z pravé', '', ' data-v="p"')}${pt('tip', 'Spíš z levé', '', ' data-v="l"')}${pt('tip', 'Ze stopy se to říct nedá', '', ' data-v="x"')}</div><p class="slabe">Nápověda: většina smyček ústí k malíku. Na otisku pravé ruky leží malík vpravo, na otisku levé vlevo.</p>`;
        let h = '<h2>Který prst stopu zanechal?</h2>'; const n = u.hotovych || 0;
        if (!V) {
          if (u.chyba) h += `<p>Některý otisk karty se nepodařilo vytvořit. ${tl('znovuNacti', 'Zkusit znovu')}</p>`;
          h += `<p class="slabe">${n < 10 ? `Karta se doplňuje, hotovo ${n} z 10.` : 'Klepnutím otevřete prst zblízka a porovnejte markanty. Stopa nemusí patřit žádnému.'}</p><div class="ruce"><div><b>Pravá ruka</b>${[0, 1, 2, 3, 4].map(prst).join('')}</div><div><b>Levá ruka</b>${[5, 6, 7, 8, 9].map(prst).join('')}</div></div>`;
          h += `${pt('kzaver', o.kand < 0 ? 'Vyberte prst' : `Stopu zanechal ${KA.PRSTY[o.kand]}`, ' hlavni-tl', vyp(o.kand < 0) + ' data-v="prst"')}<div class="volby jedna">${pt('kzaver', 'Nikdo z této karty', '', ' data-v="zadny"' + vyp(n < 10))}${pt('kzaver', 'Stopa na závěr nestačí', '', ' data-v="nepr"' + vyp(n < 10))}</div><p class="slabe">Podle české praxe je k identifikaci potřeba aspoň 10 markantů, k vyloučení aspoň 7.</p>`; return h;
        }
        const q = STAVY[V.stav], jm = z => typeof z === 'number' ? KA.PRSTY[z] : z === 'zadny' ? 'nikdo z této karty' : 'neprůkazné';
        h += verdikt(q[0], q[1], `<span><span>Stopu zanechal:</span> <b>${u.kde >= 0 ? KA.PRSTY[u.kde] : 'nikdo z této karty'}</b></span><span><span>Váš závěr:</span> <span>${jm(o.zaver)}</span>${V.stav === 'ok' ? '' : `. <span>Správně měl být:</span> <span>${jm(V.spravne)}</span>`}</span><span class="slabe">Čitelné markanty stopy: ${u.pocet}.</span>${V.stav === 'falesna' ? '<span class="slabe">Tohle je mylné ztotožnění, nejhorší možný omyl.</span>' : ''}`);
        const pr = KA.pravaRuka(u.typ), pp = KA.poPrstech(u.typ), mx = Math.max(...pp), proc = v => Math.round(100 * v) + ' %';
        h += `<h3>Co se dalo říct jen ze vzoru</h3><p><span>${K.TYPY[u.typ].nazev}</span>. <span>${V.tipOk ? 'Váš odhad ruky byl podložený.' : 'Váš odhad ruky podložený nebyl.'}</span> <span>${pr > 0.7 || pr < 0.3 ? `Takový vzor bývá v ${proc(Math.max(pr, 1 - pr))} případů na ${pr > 0.5 ? 'pravé' : 'levé'} ruce.` : `Takový vzor je na obou rukách podobně častý, na pravé v ${proc(pr)} případů.`}</span></p>
<table class="tab pruhy"><tbody>${pp.map((v, i) => `<tr${i === u.kde ? ' class="ano"' : ''}><td>${KA.PRSTY[i]}</td><td><i style="width:${Math.round(100 * v / mx)}%"></i></td><td>${proc(v)}</td></tr>`).join('')}</tbody></table><p class="slabe">Je to jen četnost vzoru na jednotlivých prstech, spočtená z evropských souborů (Razavi, Reed, Wohlleb). Prst určí teprve porovnání markantů.</p>`;
        const pk = KA.primarni(u.typy); h += `<details><summary>Třídění karty podle FBI</summary><p class="slabe">Primární klasifikace této karty je <b>${pk[0]}/${pk[1]}</b>. Závity dostanou hodnotu podle prstu (16, 16, 8, 8, 4, 4, 2, 2, 1, 1), sudé prsty se sečtou v čitateli, liché ve jmenovateli a k oběma se přičte jedna. Dřív se tak karty řadily do kartoték. Osobu to neurčuje.</p></details>`;
        return h + A.dal();
      }
    };
    const prst = i => { const O = S.uloha.otisky[i]; return `<button type="button" class="tl" data-kand="${i}"${vol(S.odp.kand === i)}${vyp(!O)}>${i + 1} <span>${KA.PRSTY[i].replace(/^\S+ /, '')}</span></button>`; };
    function kartaTip(v) { S.odp.tip = v; A.dve(true); requestAnimationFrame(() => { uvid(-1); A.obnov(); }); $('kandidati').innerHTML = '<button type="button" class="tl" data-kand="-1">Celá karta</button>'; }
    function kartaZaver(v) { const u = S.uloha, o = S.odp; if (S.vys || (v === 'prst' && o.kand < 0)) return; o.zaver = v === 'prst' ? o.kand : v; S.vys = KA.vyhodnot(u, o); A.zapis(u, S.vys.body, { z: [[u.kde >= 0 ? 1 : 0, typeof o.zaver === 'number' ? 'shoda' : o.zaver, S.vys.stav]], h: S.vys.tipOk ? 1 : 0 }); if (u.kde >= 0) uvid(u.kde); A.obnov(); $('panel').scrollTop = 0; }

    /* ================= kurz ================= */
    const BLOKY = ['První kroky', 'Jako znalec', 'Těžké stopy a poškozený prst'], UCI = {
      vzor1: 'Poznat oblouk, smyčku vlevo a vpravo a závit podle delt.', linie1: 'Spočítat linie podél nakreslené úsečky.', markanty1: 'Najít konce a vidlice.', porovnani1: 'Spárovat markanty velké stopy a rozhodnout.',
      vzor2: 'Rozlišit všech sedm vzorů včetně podtypů závitu.', linie2: 'Najít jádro a deltu bez pomoci.', markanty2: 'Pojmenovat sedm druhů markantů.', porovnani2: 'Porovnat pootočenou a protaženou stopu.', karta1: 'Najít prst na kartě a poznat, co o ruce říká vzor.', acev1: 'Projít celý postup: nejdřív rozbor, pak otisky.',
      markanty3: 'Číst stopu sejmutou práškem.', markanty4: 'Odlišit markant od konce, který udělala jizva.', porovnani3: 'Poznat, kdy je správný závěr neprůkazné.', porovnani4: 'Vysvětlit rozdíl způsobený poraněním.', karta2: 'Počítat s tím, že prst na kartě být nemusí.', acev3: 'Projít celý postup na těžké stopě.'
    };
    function kurz() {
      const p = KU.postup(A.ulozeno), t = p.lekce[p.ted], hod = l => { const s = l.stav; return s.hotovo ? '✓ hotovo' : s.pocet ? `${Math.min(s.okno, s.potreba)} z ${s.potreba}, průměr ${s.prumer} %` : `0 z ${s.potreba}`; };
      $('kurzTelo').innerHTML = `<section><h2>Kurz</h2><p class="uvodni">${p.ted < 0 ? 'Prošli jste celý kurz. Kteroukoli lekci můžete opakovat.' : p.hotovych ? `Hotové lekce: ${p.hotovych} z ${p.lekce.length}.` : 'Šestnáct lekcí od prvního vzoru po celý postup znalce.'}</p>
<p>Lekce je hotová, když mají poslední zadání za sebou průměr aspoň 80 % a není mezi nimi mylné ztotožnění cizího prstu. Počítá se jen první pokus o každé číslo. Lekce můžete přeskakovat.</p>
${t ? `<p>${pt('lekce', `<span>Pokračovat:</span> <span>${NAZVY[t.d]}</span>, <span>${UROVNE[t.u]}</span>`, ' hlavni-tl velke', ` data-v="${t.id}"`)}</p>` : ''}${t && t.stav.tezke ? `<p>Tahle lekce zatím nejde. Zkuste si nejdřív projít <button type="button" class="odkaz" data-cvic="zaklady">Základy</button> nebo se vrátit o úroveň níž.</p>` : ''}</section>
${BLOKY.map((b, i) => `<section><h2>${b}</h2><ol class="lekce">${p.lekce.filter(l => l.blok === i).map(l => `<li class="${l.stav.hotovo ? 'hot' : l === t ? 'ted' : ''}"><div><b><span>${NAZVY[l.d]}</span>, <span>${UROVNE[l.u]}</span></b><span class="slabe">${UCI[l.id]}</span></div><span class="stav">${hod(l)}</span>${pt('lekce', l.stav.hotovo ? 'Opakovat' : 'Otevřít', '', ` data-v="${l.id}"`)}</li>`).join('')}</ol></section>`).join('')}
<section><h2>Co se vám plete</h2>${plete()}<p class="slabe">Vzory a porovnání kurz vybírá asi v polovině případů podle vašich chyb, zbytek je náhodný. Úspěšnost v kurzu proto bývá nižší než při náhodném výběru.</p></section>`;
    }
    const lekceTed = () => KU.LEKCE.find(l => l.id === S.kurz);
    function kurzOtevri(id) { const l = KU.LEKCE.find(q => q.id === id); S.kurz = id; S.opakovane = false; A.zadani(l.d, l.u); }
    function kurzDal() { const p = KU.postup(A.ulozeno), l = p.lekce.find(q => q.id === S.kurz); if (S.lekceHotova === S.kurz && p.ted >= 0) { S.lekceHotova = null; kurzOtevri(p.lekce[p.ted].id); } else A.zadani(l.d, l.u); }
    function kurzPata() {
      const p = KU.postup(A.ulozeno), l = p.lekce.find(q => q.id === S.kurz); if (!l) return ''; const s = l.stav, t = p.lekce[p.ted];
      return `<div class="uspech"><b>${UCI[l.id]}</b><br><span>${S.lekceHotova === l.id ? 'Lekce je hotová.' : s.hotovo ? 'Lekci už máte hotovou, tohle je opakování.' : `Zadání v lekci: ${s.okno} (z ${s.potreba}), průměr ${s.prumer} %`}</span>${s.omyl && !s.hotovo ? '<br><span>Mezi posledními zadáními je mylné ztotožnění, proto lekce hotová není.</span>' : ''}${S.lekceHotova === l.id && t ? `<br><span>Další zadání už bude z lekce:</span> <span>${NAZVY[t.d]}</span>, <span>${UROVNE[t.u]}</span>` : ''}<br><button type="button" class="odkaz" data-profi="kurz">Přehled kurzu</button></div>`;
    }

    /* ---------- co se plete a výsledky ---------- */
    function plete() {
      const R = KU.rozbor(A.ulozeno.vysledky), ven = [], N = t => `<span>${K.TYPY[t].nazev}</span>`, D = t => `<span>${K.DRUHY[t].kratce}</span>`, zl = (a, b) => `${a} z ${b}`;
      if (R.vzor) ven.push(`<h3>Vzory</h3><table class="tab"><thead><tr><th>Skutečný vzor</th><th>Poznáno</th></tr></thead><tbody>${C.TYPY.filter(t => R.vzor.typy[t]).map(t => `<tr><td>${N(t)}</td><td>${zl(...R.vzor.typy[t])}</td></tr>`).join('')}</tbody></table>${R.vzor.plete.length ? `<ul>${R.vzor.plete.slice(0, 3).map(([a, b, n]) => `<li>${N(a)} → ${N(b)}: ${n}×</li>`).join('')}</ul>` : ''}`);
      if (R.markanty) { const q = Object.entries(R.markanty.druhy).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]); ven.push(`<h3>Markanty</h3><table class="tab"><thead><tr><th>Druh</th><th>Nalezeno</th></tr></thead><tbody>${q.map(([d, v]) => `<tr><td>${D(d)}</td><td>${zl(...v)}</td></tr>`).join('')}</tbody></table>${R.markanty.plete.length ? `<ul>${R.markanty.plete.slice(0, 3).map(([a, b, n]) => `<li>${D(a)} → ${D(b)}: ${n}×</li>`).join('')}</ul>` : ''}<p class="slabe">Značky, kde žádný markant není: ${R.markanty.falesne}. Značky na koncích u jizvy: ${R.markanty.jizvy}.</p>`); }
      if (R.linie) { const L = R.linie, p = L.posun; ven.push(`<h3>Počítání linií</h3><p><span>Do jedné linie přesně:</span> <span>${zl(L.presne, L.n)}</span>. ${L.n >= 5 && Math.abs(p) >= 0.8 ? `<span>${p > 0 ? 'Spíš počítáte víc, než je. Deltu a jádro nepočítejte a každou linii jen jednou.' : 'Spíš počítáte míň, než je. Přibližte si obraz, linie bývají nahusto u delty.'}</span>` : ''}${L.sam ? ` <span>Jádro vedle: ${L.jadro}, delta vedle: ${L.delta}.</span>` : ''}</p>`); }
      if (R.zavery) { const Z = R.zavery, s = k => Z.stavy[k] || 0; ven.push(`<h3>Závěry</h3><table class="tab"><tbody>${[['Mylné ztotožnění cizího prstu', zl(s('falesna'), Z.cizi)], ['Mylné vyloučení správného prstu', zl(s('falesneVylouceni'), Z.vlastni)], ['Závěr bez dostatku markantů', s('predcasna') + s('predcasneVylouceni')], ['Shoda bez deseti dvojic', s('nepodlozeno')], ['Zbytečně neprůkazné', s('prilisOpatrne')]].map(q => `<tr><td>${q[0]}</td><td>${q[1]}</td></tr>`).join('')}</tbody></table>`); }
      return ven.length ? `<div class="pletky">${ven.map(v => `<div>${v}</div>`).join('')}</div>` + ((R.vzor && R.vzor.plete.length) || (R.markanty && R.markanty.plete.length) ? '<p class="slabe">Šipka vede od skutečnosti k tomu, co jste zvolili.</p>' : '') : '<p>Zatím není z čeho počítat. Vyhodnoťte pár zadání.</p>';
    }
    function vysledky() {
      const U = A.ulozeno, V = U.vysledky, P = KU.prvni(V), pr = q => Math.round(q.reduce((a, v) => a + v.b, 0) / q.length); let h = V.length ? '' : '<p>Zatím tu nic není. Vyhodnoťte první zadání.</p>';
      if (U.overeni.length) h += `<h3>Čekají na slepé ověření</h3>${cekajici()}`;
      if (V.length) {
        const pre = Object.values(U.preskoceno).reduce((a, b) => a + b, 0);
        h += `<table class="tab"><thead><tr><th>Cvičení</th><th>Zadání</th><th>Průměr</th></tr></thead><tbody>${Object.keys(NAZVY).map(d => { const q = P.filter(v => v.d === d); return q.length ? `<tr><td>${NAZVY[d]}</td><td>${q.length}</td><td>${pr(q)} %</td></tr>` : ''; }).join('')}</tbody></table><p class="slabe"><span>Počítají se jen první pokusy.</span>${pre ? ` <span>Přeskočená zadání bez odpovědi: ${pre}. Do průměru nevstupují.</span>` : ''}</p>${hotova()}`;
        h += `<h3>Co se vám plete</h3>${plete()}<h3>Poslední zadání</h3><div class="volby">${V.slice(-16).reverse().map(v => `<button type="button" class="tl" data-otevri-zad="${A.klic(v.d, v.u, v.s)}"><span>${NAZVY[v.d]}</span>, <span>${UROVNE[v.u]}</span>: ${v.b} %</button>`).join('')}</div><p class="slabe">Klepnutím se zadání otevře znovu.</p><div class="radek"><button type="button" class="tl" id="vysCsv">Uložit tabulku (CSV)</button><button type="button" class="tl" id="vysSmaz">Smazat výsledky</button></div>`;
      } return h;
    }

    /* ================= protokol a karta k tisku ================= */
    let strany = [], nazev = '', dokBeh = 0; function zahodDokument() { dokBeh++; A.uvolni(strany); strany = []; $('dokNahled').innerHTML = ''; A.vyprazdniTisk(); } $('dDok').addEventListener('close', zahodDokument);
    function dokument(titul, delej) { $('dDokNad').textContent = titul; $('dokMoznosti').innerHTML = ''; const kresli = async () => { const beh = ++dokBeh; $('dokTisk').disabled = $('dokPdf').disabled = true; const n = await A.naObrazy(delej()); if (beh !== dokBeh) { A.uvolni(n); return; } A.uvolni(strany); strany = n; A.doNahledu('dokNahled', strany); $('dokTisk').disabled = $('dokPdf').disabled = false; }; $('dDok').showModal(); kresli(); return kresli; }
    function volba(text, zap, zmen) { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'); l.className = 'zaskrt'; i.type = 'checkbox'; i.checked = zap; i.onchange = () => zmen(i.checked); s.textContent = text; l.append(i, s); $('dokMoznosti').append(l); }
    function protokol() {
      const u = S.uloha, o = S.odp; if (!u || u.druh !== 'acev' || o.faze !== 'C' || !o.zaver.every(Boolean)) return; let pravda = false; nazev = 'otisky-protokol-' + (S.kod || A.klic('acev', u.uroven, u.seed));
      const kresli = dokument('Cvičný protokol', () => OTISKY_LIST.protokol({ u, o, v: S.vys, pravda, over: S.srovnani, znacka: S.kod ? 'Ověření ' + S.kod : `Zadání č. ${u.uroven}-${u.seed}`, datum: datum(), uroven: UROVNE[u.uroven], tridy: TRIDY, zavery: OTISKY_LIST.ZAVERY })); if (S.vys) volba('Přidat stranu s vyhodnocením proti pravdě', false, a => { pravda = a; kresli(); });
    }
    function kartaTisk() { const u = S.uloha; let r = !!S.vys; nazev = 'otisky-karta-' + u.uroven + '-' + u.seed; const kresli = dokument('Karta deseti otisků k tisku', () => OTISKY_LIST.karta(u, `Zadání č. ${u.uroven}-${u.seed}`, r)); volba('Přidat řešení', r, a => { r = a; kresli(); }); }
    $('dokTisk').onclick = async () => { await A.doTisku(strany); window.print(); }; $('dokPdf').onclick = () => A.ulozPdf(strany, nazev);
    const doNabidky = () => { const u = S.uloha, v = []; if (u && u.druh === 'acev') v.push(['Protokol o porovnání…', protokol, '', 0, S.odp.faze !== 'C' || !S.odp.zaver.every(Boolean)]); if (u && u.druh === 'karta') v.push(['Karta k tisku a PDF…', kartaTisk, '', 0, u.hotovych < 10]); return v; };

    /* ================= tlačítka ================= */
    async function akce(d) {
      const a = d.profi, o = S.odp, zm = f => A.zmena(f);
      if (a === 'kurz') { S.kurz = false; A.rezim('kurz'); } else if (a === 'lekce') kurzOtevri(d.v); else if (a === 'tip') kartaTip(d.v); else if (a === 'kzaver') kartaZaver(d.v); else if (a === 'protokol') protokol();
      else if (a === 'jisty' || a === 'nejisty') { jisty = a === 'jisty'; A.panel(); } else if (a === 'trida') zm(q => { q.trida = d.v; });
      else if (a === 'uzavrit') { if (!PO.lzeUzavrit(o)) return; if (o.trida === 'dost' && o.zn.length < 10 && !await Dialog.potvrd(`Stopu jste označili za upotřebitelnou, ale zapsali jste jen ${o.zn.length} značek. Přesto rozbor uzavřít?`)) return; if (S.odp !== o || o.faze !== 'A') return; zamkni(); otevriOtisky(); }
      else if (a === 'nesedi') zm(PO.nesedi); else if (a === 'nevybrat') { o.roz = null; A.obnov(); } else if (a === 'zrusZn') zm(q => PO.zrusDoplnenou(q, q.roz)); else if (a === 'smazDv') zm(q => { q.dv[q.kand].splice(+d.v, 1); }); else if (a === 'smazNe') zm(q => { q.ne[q.kand].splice(+d.v, 1); }); else if (a === 'vysvetli') zm(q => { const r = q.ne[q.kand][+d.v]; r.v = r.v ? 0 : 1; });
      else if (a === 'zaver') zm(q => { q.zaver[+d.ki] = d.v; }); else if (a === 'hned') { if (vyhodnotAcev()) { S.srovnani = null; A.zapis(S.uloha, S.vys.body, PO.podrobnosti(S.vys)); A.obnov(); $('panel').scrollTop = 0; } }
      else if (a === 'zapecet') zapecet(); else if (a === 'dokonci') dokonci(); else if (a === 'predat') overeni(S.zapeceteno.k); else if (a === 'kdo') { S.kdo = d.v; S.kdoCeka = false; A.panel(); }
      else if (a === 'odkaz') { const t = location.href.split('#')[0].split('?')[0] + '#overeni-' + S.zapeceteno.k; try { await navigator.clipboard.writeText(t); Dialog.info('Odkaz k ověření je ve schránce.'); } catch (e) { await Dialog.zeptej('Odkaz k ověření', t); } }
    }
    return { karta, zapecetene, ukazPecet, zmenaJinde, overeni, seznamOvereni, kurz, kurzDal, kurzPata, vysledky, doNabidky, akce };
  }
  window.OTISKY_PROFI = { karta, pripoj };
})();
