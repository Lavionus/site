/* ============================================================
   Reproboxy na míru – ovládání druhé vrstvy stránky: typy beden, úprava zvuku, měření a doladění výhybky,
   místnost, stavba a hledání návrhu. Načítá se před ui.js, které si vše vyzvedne voláním REPRO_DALSI(nástroje).
   ============================================================ */
(function () {
  'use strict';
  window.REPRO_DALSI = function (A) {
    const { $, $$, R, B, PR, G, F, ME, PS, PO, vz, tr, esc, kopie, spany } = A, NA = window.REPRO_NAVRHAR, ST = window.REPRO_STAVBA, K = R.K, omez = (x, a, b) => Math.max(a, Math.min(b, x)), sBednou = (f) => () => A.sBednou(f)();
    const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };

    /* ---------- pole, která se tvoří skriptem ---------- */
    $('pzV').innerHTML = PR.ZARICE.map((z) => `<option value="${z.id}">${esc(z.nazev)}</option>`).join('') + '<option value="vlastni">vlastní hodnoty</option>';
    for (const e of $$('[data-eq]')) { const k = e.dataset.eq, c = 'abc'.indexOf(k) + 1; e.innerHTML = `<label for="eq_${k}">Pásmo ${c}</label><select id="eq_${k}" data-c="eq.${k}.typ"><option value="">vypnuto</option><option value="nizke">všechny basy</option><option value="vrchol">jen kolem kmitočtu</option><option value="vysoke">všechny výšky</option></select><div class="m3" data-kdyz="eq.${k}.typ!="><div><label for="eq_${k}f">Kmitočet (Hz)</label><input type="number" id="eq_${k}f" data-c="eq.${k}.f" min="10" max="5000" step="1"></div><div><label for="eq_${k}g">Zdvih (dB)</label><input type="number" id="eq_${k}g" data-c="eq.${k}.g" min="-18" max="15" step="0.5"></div><div><label for="eq_${k}q">Ostrost Q</label><input type="number" id="eq_${k}q" data-c="eq.${k}.q" min="0.2" max="12" step="0.1"></div></div>`; }

    /* ============================================================ projekt: místnost, měření, ceny ============================================================ */
    function srovnejMistnost(M) {
      M.d = omez(M.d, 1.5, 12); M.s = omez(M.s, 1.5, 12); M.v = omez(M.v, 1.8, 5); M.t60 = omez(M.t60, 0.15, 2); const m = 0.1;
      for (const k of ['z', 'p']) { M[k + 'x'] = +omez(M[k + 'x'], m, M.d - m).toFixed(2); M[k + 'y'] = +omez(M[k + 'y'], m, M.s - m).toFixed(2); M[k + 'z'] = +omez(M[k + 'z'], 0.05, M.v - 0.05).toFixed(2); } return M;
    }
    function normalizuj(p, v) {
      const M = Object.assign({}, PR.MISTNOST), z = v.mistnost; if (z && typeof z === 'object') for (const k in M) if (typeof z[k] === 'number' && isFinite(z[k])) M[k] = z[k]; p.mistnost = srovnejMistnost(M);
      p.ceny = {}; if (v.ceny && typeof v.ceny === 'object') for (const k of Object.keys(v.ceny).slice(0, 80)) if (typeof v.ceny[k] === 'number' && v.ceny[k] >= 0 && isFinite(v.ceny[k])) p.ceny[k.slice(0, 40)] = v.ceny[k];
      const me = v.mereni; p.mereni = null; if (me && typeof me === 'object') { const o = { id: String(me.id || '').slice(0, 20) || 'm' }; for (const k of KRIVKY) { const q = me[k.id]; if (q && Array.isArray(q.b) && q.b.length >= 8 && q.b.length <= 400 && q.b.every((b) => Array.isArray(b) && b.length === 3 && b.every((x) => typeof x === 'number' && isFinite(x)) && b[0] > 0)) o[k.id] = { b: q.b, faze: q.faze ? 1 : 0, nazev: String(q.nazev || '').slice(0, 80) }; } if (KRIVKY.some((k) => o[k.id])) p.mereni = o; }
      if (!p.mereni) for (const n of p.navrhy) n.vyh.mereni = false;
    }

    /* ============================================================ typy beden ============================================================ */
    const JMENA = { uzavrena: 'Uzavřená', reflex: 'Bassreflex', pasivni: 'Pasivní zářič', pasmova: 'Pásmová propust' }, SAMO = (t) => Object.values(JMENA).some((j) => [j, tr(j)].some((x) => new RegExp(`^${x}( [\\d.,]+ l)?( \\(\\d+\\))?$`).test(t))), nazvi = (n) => { const V = n.vb + (n.typ === 'pasmova' ? n.vp : 0); return A.volne(`${tr(JMENA[n.typ])} ${F(V, V < 10 ? 1 : 0)} l`); };
    /** Přepne typ bedny a dopočítá, co k němu patří; samočinný název (typ a objem) se přepíše také. */
    function prepni(n, typ) { const sam = SAMO(n.nazev), byl = n.typ; prevest(n, typ); if (sam && n.typ !== byl) { n.nazev = ''; n.nazev = nazvi(n); } }
    function prevest(n, typ) {
      const ts = A.menic(n), nahrad = (q) => { for (const k of Object.keys(n)) delete n[k]; Object.assign(n, q); }; if (R.menic(ts, vz).chybi.length) { n.typ = typ; return; }
      if (typ === 'pasmova') { const q = NA.propust(n, ts, vz); if (q) nahrad(q); else { Dialog.chyba(NELZE()); } } else if (typ === 'pasivni') nahrad(NA.sZaricem(n, ts, vz));
      else { if (n.typ === 'pasmova' && typ === 'reflex') { const V = A.vypocet(n), q = R.naladeni(V.S.qts, n.ql); if (q) { n.vb = +Math.min(1000, V.m.Vas / q.alfa * 1000 / B.VYPLN[n.vypln].k).toPrecision(3); n.fb = +(q.h * V.m.fs).toFixed(1); } } n.typ = typ; const V = A.vypocet(n); if (V.nalezy.some((q) => q.u === 'chyba')) nahrad(NA.srovnej(n, ts, vz)); }
    }
    /** Návrh, který by nešel postavit, dostane jiný tvar bedny nebo nátrubek. Vrací, jestli teď postavit jde. */
    function srovnej(n) { const jde = () => !A.vypocet(n).nalezy.some((q) => q.u === 'chyba'); if (R.menic(A.menic(n), vz).chybi.length || jde()) return true; const q = NA.srovnej(n, A.menic(n), vz); for (const k of Object.keys(n)) delete n[k]; Object.assign(n, q); return jde(); }
    const NELZE = () => 'S tímto reproduktorem pásmová propust nejde navrhnout. Zkuste jiný typ bedny.';
    function naladPropust() { const n = NA.propust(A.N(), A.menic(A.N()), vz); if (!n) { Dialog.chyba(NELZE()); return; } A.zmen(() => { const c = A.N(); Object.assign(c, n); }); const U = A.vypocet(A.N()).U; Dialog.info(`Komory ${F(n.vb, 1)} a ${F(n.vp, 1)} l, ladění ${F(n.fb, 1)} Hz, hraje od ${F(U.f3)} do ${F(U.f3h)} Hz`); }

    /** Texty v levém panelu, které patří k novým volbám. */
    function panel(V) {
      const { n, m, S } = V; let t = ''; if (m.celkem > 1) { t = `Celkem ${m.celkem} měniče, dohromady ${F(m.z, 1)} Ω.`; if (m.celkem > 4) t = `Celkem ${m.celkem} měničů, dohromady ${F(m.z, 1)} Ω.`; if (n.zapojeni === 'sp' && m.ns === 1) t = `Sériově-paralelně jde zapojit čtyři a víc měničů. Počítá se paralelně, ${F(m.z, 1)} Ω.`; } text('zapojInfo', t);
      if (n.typ === 'pasivni' && S.m1) $('zaricInfo').innerHTML = spany(S.pridat >= -0.005 * S.m0 * 1000 ? [`Závaží na jeden zářič: ${F(Math.max(0, S.pridat), S.pridat < 20 ? 1 : 0)} g.`, `Bez závaží by bedna ladila na ${F(S.fbBez, 1)} Hz.`] : [`Zářič je příliš těžký, i bez závaží ladí na ${F(S.fbBez, 1)} Hz.`]);
      if (n.prostor === 'volne' && !V.bed.chyba) { const f = PS.stredSchodu(A.ohybNavrhu(n, V.ts, V.bed)); $('prostorInfo').innerHTML = spany([`Pod ${F(f)} Hz zvuk obtéká bednu dozadu a bas zeslábne až o 6 dB.`, 'Dolní mez −3 dB se dál udává pro bednu u stěny a bez ekvalizéru.']); } else $('prostorInfo').innerHTML = '';
      const d = $('skEq'), je = n.lt.je && n.typ === 'uzavrena' || 'abc'.split('').some((k) => n.eq[k].typ && n.eq[k].g); if (je && !d.dataset.videl) { d.open = true; d.dataset.videl = 1; }
    }
    /** O kolik se výsledek posune, když se kus liší od datového listu o ±10 %. */
    function odchylky(V) {
      if (V.m1.chybi.length) return []; const { n, ts } = V; let a = Infinity, b = 0, s = 0; const kf = B.VYPLN[n.vypln].k;
      for (const f of [0.9, 1.1]) for (const v of [0.9, 1.1]) for (const q of [0.9, 1.1]) { const M = R.meze(R.soustava(R.skupina(R.menic(Object.assign({}, ts, { fs: ts.fs * f, vas: ts.vas * v, qes: ts.qes * q }), vz), n.pocet, n.zapojeni, n.iso), Object.assign({}, n, { vypln: kf, sp: 0 }), vz)); if (isFinite(M.f3)) { a = Math.min(a, M.f3); b = Math.max(b, M.f3); s = Math.max(s, n.typ === 'pasmova' ? M.spicka : M.spickaB); } }
      return b ? [{ u: 'tip', t: `Skutečný reproduktor se od údajů liší. Při odchylkách do 10 % vyjde dolní mez mezi ${F(a)} a ${F(b)} Hz`, r: s > 1.5 ? `Převýšení může být až ${F(s, 1)} dB. Změřte svůj kus dřív, než začnete řezat.` : 'Změřte svůj kus dřív, než začnete řezat.' }] : [];
    }

    /* ============================================================ měření reproduktorů ============================================================ */
    const KRIVKY = [{ id: 'basF', druh: 'frd', t: 'Bas – hladina (FRD)' }, { id: 'basZ', druh: 'zma', t: 'Bas – impedance (ZMA)' }, { id: 'vysF', druh: 'frd', t: 'Výšky – hladina (FRD)' }, { id: 'vysZ', druh: 'zma', t: 'Výšky – impedance (ZMA)' }]; let cekaNa = null, pamMer = { id: null };
    function zMereni() {
      const m = A.P().mereni; if (!m || !m.basF || !m.vysF) return { chybi: true }; if (pamMer.id === m.id) return pamMer.v; const o = { dopoctena: false };
      const pr = (k, druh) => { if (!k) return null; let q = k; if (!k.faze) { const fz = ME.minFaze(k.b.map((b) => [b[0], druh === 'zma' ? R.db(b[1]) : b[1]])); q = { b: k.b.map((b, i) => [b[0], b[1], fz[i]]) }; if (druh === 'frd') o.dopoctena = true; } return (f) => ME.hodnota(q, f, druh); };
      Object.assign(o, { Fb: pr(m.basF, 'frd'), Fv: pr(m.vysF, 'frd'), Zb: pr(m.basZ, 'zma'), Zv: pr(m.vysZ, 'zma') }); pamMer = { id: m.id, v: o }; return o;
    }
    const noveId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    function mereniStranka(V) {
      const m = A.P().mereni; $('mereniSoubory').innerHTML = KRIVKY.map((k) => `<button class="tl" data-mer="${k.id}"><span>${k.t}</span><small${m && m[k.id] ? ' data-i18n="ne"' : ''}>${m && m[k.id] ? esc(tr(m[k.id].nazev)) : 'vybrat soubor'}</small></button>`).join('') + (V.n.vyh.mereni && (!m || !m.basF || !m.vysF) ? '<p class="pozn">Aby se dalo počítat z měření, nahrajte hladinu obou reproduktorů.</p>' : ''); $('tlMerSmaz').hidden = !m;
    }
    $('mereniSoubory').addEventListener('click', (e) => { const b = e.target.closest('[data-mer]'); if (b) { cekaNa = b.dataset.mer; $('souborMer').click(); } });
    $('souborMer').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && cekaNa) nactiMereni(cekaNa, await f.text(), f.name); });
    function nactiMereni(id, t, nazev) {
      const k = KRIVKY.find((q) => q.id === id); if (new RegExp(`\\.${k.druh === 'frd' ? 'zma' : 'frd'}$`, 'i').test(nazev || '')) { Dialog.chyba(k.druh === 'frd' ? 'Soubor ZMA obsahuje impedanci, sem patří hladina (FRD).' : 'Soubor FRD obsahuje hladinu, sem patří impedance (ZMA).'); return false; }
      const o = ME.nacti(t, k.druh); if (o.chyba) { Dialog.chyba(o.chyba); return false; }
      A.zmen(() => { const P = A.P(); P.mereni = Object.assign({}, P.mereni, { id: noveId(), [id]: { b: o.b, faze: o.faze ? 1 : 0, nazev: String(nazev || id).slice(0, 80) } }); if (P.mereni.basF && P.mereni.vysF) { const n = A.N(); n.vyh.mereni = true; n.vyh.hodnoty = {}; } }); Dialog.info(o.faze ? `Načteno bodů: ${o.bodu}.` : `Načteno bodů: ${o.bodu}. Soubor nemá fázi, dopočítá se.`); return true;
    }
    function dolad() {
      const V = A.vypocet(A.N()), y = V.vyh; if (!y) return; const n = V.n.vyh, P0 = Object.assign(ME.kopie(A.vyhTabulka(V))), zT = ME.rozbor(P0, y.D, n.f, ...y.pasmo).zMin, d = ME.dolad(P0, y.D, { typ: n.typ, fx: n.f, f0: y.pasmo[0], f1: y.pasmo[1], zMin: Math.min(3.2, zT), rady: n.rady });
      if (d.po.odch >= y.roz.odch - 0.005) { Dialog.info('Lepší hodnoty součástek už se nenašly.'); return; }
      A.zmen(() => { const h = { obr: d.P.obratit ? 2 : 1 }; for (const k of ME.klice(d.P)) { const x = ME.cti(d.P, k); if (isFinite(x) && x > 0) h[k] = +x.toPrecision(3); } A.N().vyh.hodnoty = h; }); const po = A.vypocet(A.N()).vyh.roz; Dialog.info(`Součet teď kolísá o ${F(po.rozpeti, 1)} dB, předtím o ${F(y.roz.rozpeti, 1)} dB.`);
    }

    /* ============================================================ místnost ============================================================ */
    const poloha = (M) => ({ d: M.d, s: M.s, v: M.v, t60: M.t60, z: [M.zx, M.zy, M.zz], p: [M.px, M.py, M.pz] }), bezK = (V) => { const S = Object.assign({}, V.S, { K: null }), t = V.K.map((b) => [b.f, V.S.K ? R.velicinyBodu(S, b.f).spl : b.spl]); return (f) => G.hodnota(t, f); };
    function hladi(b, sir = 1 / 6) { return b.map(([f], i) => { let s = 0, n = 0; for (let j = i; j >= 0 && f / b[j][0] < Math.pow(2, sir / 2); j--) { s += Math.pow(10, b[j][1] / 10); n++; } for (let j = i + 1; j < b.length && b[j][0] / f < Math.pow(2, sir / 2); j++) { s += Math.pow(10, b[j][1] / 10); n++; } return [f, 10 * Math.log10(s / n)]; }); }
    let pamM = {};
    function mistnostStranka(V) {
      const M = A.P().mistnost, L = poloha(M); for (const e of $$('[data-m]')) if (e !== document.activeElement) { const h = M[e.dataset.m]; if (e.tagName === 'SELECT' && ![...e.options].some((o) => +o.value === h)) e.insertAdjacentHTML('beforeend', `<option value="${h}">${F(h, 2)} s</option>`); e.value = h; }
      kresliPlan(V, M); const kl = JSON.stringify(L); if (pamM.kl !== kl) { const H = PS.mistnost(L, vz, 300); pamM = { kl, b: R.rada(20, 300, 260).map((f) => [f, R.db(Math.max(1e-6, K.abs(H(f))))]) }; }
      const spl = bezK(V), b = pamM.b, hl = hladi(b), v = PO.vetaMistnosti(hl), rady = [{ b: b.map(([f]) => [f, spl(f)]), barva: 'var(--text-faint)', cislo: 1, nazev: tr('Bez místnosti, 1 m'), carka: '5 4' }, { b: b.map(([f, h]) => [f, h + spl(f)]), barva: 'var(--n0)', cislo: 2, nazev: tr('V místě poslechu'), akt: true }], max = Math.max(...rady.flatMap((r) => r.b.map((q) => q[1]))), h = Math.ceil((max + 1) / 5) * 5;
      const box = $('mistGraf'); if (!box.children.length) box.innerHTML = '<div class="graf velky" data-g="mist"><div class="hl"><b>Bas v místě poslechu</b><span>dB</span></div><div class="pl" style="height:300px"></div><p class="veta"></p></div>';
      G.kresli(box.querySelector('.pl'), { nazev: 'Bas v místě poslechu', osaY: [h - 50, h], krok: 10, rady, f0: 20, f1: 300 }); box.querySelector('.veta').innerHTML = spany([v.t, 'Posuňte bednu nebo židli a sledujte, co se změní.']);
      const w = PS.vlastni(L, 200, vz).slice(0, 8), C = (n, a, x) => Math.cos(n * Math.PI * a / x), jm = ['délka', 'šířka', 'výška']; $('mistTab').innerHTML = `<table><tr><th>Stojatá vlna</th><th class="vl">Mezi stěnami</th><th class="vl">V místě poslechu</th></tr>${w.map((q) => { const s = Math.abs(C(q.n[0], M.zx, M.d) * C(q.n[1], M.zy, M.s) * C(q.n[2], M.zz, M.v) * C(q.n[0], M.px, M.d) * C(q.n[1], M.py, M.s) * C(q.n[2], M.pz, M.v)); return `<tr><td>${F(q.f, 1)} Hz</td><td class="vl">${q.n.map((x, i) => (x ? `<span>${jm[i]}</span>` : '')).filter(Boolean).join(' + ')}</td><td class="vl"><span>${s > 0.4 ? 'silně zesílí' : s > 0.12 ? 'trochu zesílí' : 'skoro se neozve'}</span></td></tr>`; }).join('')}</table>`;
    }
    function kresliPlan(V, M) {
      const k = Math.min(340 / M.s, 420 / M.d), w = M.s * k, h = M.d * k, bw = Math.max(26, V.bed.chyba ? 26 : V.bed.W / 1000 * k), bh = Math.max(20, V.bed.chyba ? 20 : V.bed.D / 1000 * k), fok = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.prvek : null;
      const pr = (id, x, y, tv, ik, popis) => `<g class="prvek" data-prvek="${id}" tabindex="0" role="button" aria-label="${popis}" transform="translate(${(y * k).toFixed(1)} ${(x * k).toFixed(1)})"><circle r="24" fill="transparent"/>${tv}<text text-anchor="middle" y="5">${ik}</text></g>`;
      $('plan').innerHTML = `<svg viewBox="-26 -26 ${(w + 52).toFixed(1)} ${(h + 52).toFixed(1)}" data-k="${k}"><rect class="zed" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/><text x="${(w / 2).toFixed(1)}" y="-10" text-anchor="middle">${F(M.s, 1)} m</text><text transform="translate(-10 ${(h / 2).toFixed(1)}) rotate(-90)" text-anchor="middle">${F(M.d, 1)} m</text>${pr('z', M.zx, M.zy, `<rect class="obal" x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="3"/>`, '🔊', 'Bedna, posouvá se tažením nebo šipkami')}${pr('p', M.px, M.py, '<circle class="obal" r="16"/>', '🪑', 'Posluchač, posouvá se tažením nebo šipkami')}</svg><p class="pozn">${spany([`Bedna je ${F(M.zx, 2)} m od přední a ${F(M.zy, 2)} m od levé stěny.`, `Posluchač je ${F(M.px, 2)} m od přední a ${F(M.py, 2)} m od levé stěny.`])}</p>`;
      if (fok) { const e = $('plan').querySelector(`[data-prvek="${fok}"]`); if (e) e.focus({ preventScroll: true }); }
    }
    let tah = null; const naPlanu = (e) => { const s = $('plan').querySelector('svg'), r = s.getBoundingClientRect(), vb = s.viewBox.baseVal, z = Math.max(vb.width / r.width, vb.height / r.height), k = +s.dataset.k; return [((e.clientY - r.top - r.height / 2) * z + vb.y + vb.height / 2) / k, ((e.clientX - r.left - r.width / 2) * z + vb.x + vb.width / 2) / k]; };
    const posad = (id, x, y, slouc) => A.zmen(() => { const M = A.P().mistnost; M[id + 'x'] = Math.round(x * 20) / 20; M[id + 'y'] = Math.round(y * 20) / 20; srovnejMistnost(M); }, slouc);
    $('plan').addEventListener('pointerdown', (e) => { const g = e.target.closest('[data-prvek]'); if (!g) return; e.preventDefault(); g.focus(); const M = A.P().mistnost, id = g.dataset.prvek, q = naPlanu(e); tah = { id, dx: M[id + 'x'] - q[0], dy: M[id + 'y'] - q[1] }; $('plan').setPointerCapture(e.pointerId); });
    $('plan').addEventListener('pointermove', (e) => { if (tah) { const q = naPlanu(e); posad(tah.id, q[0] + tah.dx, q[1] + tah.dy, 'plan-' + tah.id); } }); for (const u of ['pointerup', 'pointercancel']) $('plan').addEventListener(u, () => { tah = null; });
    $('plan').addEventListener('keydown', (e) => { const g = e.target.closest('[data-prvek]'), s = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!g || !s) return; e.preventDefault(); const M = A.P().mistnost, id = g.dataset.prvek, o = e.shiftKey ? 0.25 : 0.05; posad(id, M[id + 'x'] + s[0] * o, M[id + 'y'] + s[1] * o, 'plan-' + id); });
    for (const e of $$('[data-m]')) e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => { const h = parseFloat(e.value); if (!isFinite(h) || (e.min && h < +e.min) || (e.max && h > +e.max)) return; A.zmen(() => { const M = A.P().mistnost; M[e.dataset.m] = h; srovnejMistnost(M); }, 'm-' + e.dataset.m); });
    function najdiMisto(kd) {
      const M = A.P().mistnost, L = poloha(M), spl = bezK(A.vypocet(A.N())), ted = PS.nerovnost(PS.mistnost(L, vz, 200), 30, 200, spl).odch, q = PS.najdiMisto(L, kd, vz, spl)[0]; if (!q || q.odch >= ted - 0.1) { Dialog.info('Lepší místo se v této místnosti nenašlo.'); return; }
      const m = kd === 'bedna' ? q.z : q.p, id = kd === 'bedna' ? 'z' : 'p'; posad(id, m[0], m[1]); Dialog.info(`Nerovnost basu klesla z ${F(ted, 1)} na ${F(q.odch, 1)} dB.`);
    }

    /* ============================================================ stavba ============================================================ */
    const materialV = (V) => ST.material(V, A.soucastky(V)), mnozstvi = (q) => `${F(q.mn, q.mn % 1 ? (q.mn < 10 ? 2 : 1) : 0).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '')} ${q.jed}`; let pamO = {}, casO = 0;
    const soucet = (r) => r.reduce((s, q) => s + (A.P().ceny[q.id] || 0) * q.mn, 0), KC = (x) => F(x, x < 100 ? 2 : 0);
    function stavbaStranka(V) {
      const { n } = V; if (V.bed.chyba) { $('matTab').innerHTML = ''; $('hmotTab').innerHTML = ''; $('postup').innerHTML = `<li>${esc(V.bed.chyba)}</li>`; $('ksText2').textContent = ''; return; }
      $('ksText2').textContent = n.ks === 1 ? tr('jednu bednu') : `${n.ks} ${tr(n.ks < 5 ? 'bedny' : 'beden')}`; const r = materialV(V), fok = document.activeElement && document.activeElement.dataset.cena, vl = A.P().menice.some((q) => q.id === n.menic);
      $('matTab').innerHTML = `<table><tr><th class="vl">Položka</th><th>Množství</th><th>Cena za jednotku</th></tr>${r.map((q) => `<tr><td class="vl"><span>${esc(q.nazev)}</span>${q.pozn ? `<br><small${q.id === 'menic' && vl ? ' data-i18n="ne"' : ''}>${esc(q.pozn)}</small>` : ''}</td><td>${mnozstvi(q)}</td><td><input type="number" class="cena" min="0" step="any" data-cena="${esc(q.id)}" value="${A.P().ceny[q.id] || ''}" aria-label="${esc(tr('Cena'))}: ${esc(tr(q.nazev))}"></td></tr>`).join('')}${soucet(r) ? `<tr><td class="vl"><b>Celkem</b></td><td></td><td><b>${KC(soucet(r))}</b></td></tr>` : ''}</table>`; if (fok) { const e = $('matTab').querySelector(`[data-cena="${CSS.escape(fok)}"]`); if (e) e.focus(); }
      const h = ST.hmotnost(V), rr = (t, x) => (x ? `<tr><td>${t}</td><td>${F(x, 1)} kg</td></tr>` : ''); $('hmotTab').innerHTML = `<table>${rr('Dřevo jedné bedny', h.drevo)}${rr('Basové reproduktory', h.menice)}${rr('Zářiče se závažím', h.zarice)}<tr><td><b>${h.uplna ? 'Jedna bedna asi' : 'Zatím bez reproduktorů'}</b></td><td><b>${F(h.drevo + h.menice + h.zarice, 1)} kg</b></td></tr></table>${h.uplna ? '' : '<p class="pozn" style="padding:6px 9px">Hmotnost reproduktoru doplníte v jeho údajích.</p>'}`;
      const ho = new Set(n.kroky.split(' ')), kr = ST.postup(V), kl = JSON.stringify([V.bed.W, V.bed.H, V.bed.D, V.bed.bedna, V.bed.roz, V.bed.P, n.typ, n.iso, kr.map((q) => q.id)]);
      $('postup').innerHTML = kr.map((q, i) => `<li class="${ho.has(q.id) ? 'hotovo' : ''}"><label><input type="checkbox" data-krok="${q.id}"${ho.has(q.id) ? ' checked' : ''}><span class="tx">${esc(q.t)}</span></label>${q.n.length && pamO.kl === kl && pamO.o[i] ? `<img src="${pamO.o[i]}" alt="">` : ''}</li>`).join('');
      if (pamO.kl !== kl) { clearTimeout(casO); casO = setTimeout(() => { if (obrazky(V, kr, kl) && !$('postup').closest('[data-s]').hidden) stavbaStranka(V); }, 250); }
    }
    /** Obrázky kroků (jen tam, kde přibyl díl); drží se, dokud se bedna nezmění. */
    function obrazky(V, kr, kl) { const s = A.scena(); if (pamO.kl === kl) return false; pamO = { kl, o: s ? s.kroky(V.bed, V.n, kr.map((q) => (q.n.length ? q : { d: null })), 276, 210) : [] }; return !!s; }
    $('postup').addEventListener('change', (e) => { const k = e.target.dataset.krok; if (k) A.zmen(() => { const n = A.N(), s = new Set(n.kroky.split(' ').filter(Boolean)); if (e.target.checked) s.add(k); else s.delete(k); n.kroky = [...s].join(' '); }); });
    $('matTab').addEventListener('change', (e) => { const k = e.target.dataset.cena; if (k == null) return; const h = parseFloat(e.target.value); A.zmen(() => { const c = A.P().ceny; if (h > 0) c[k] = h; else delete c[k]; }); });
    const csvMaterial = sBednou((V) => { const r = materialV(V), c = A.P().ceny; A.stahni(A.csv([['Položka', 'Množství', 'Jednotka', 'Cena za jednotku', 'Cena', 'Poznámka'].map(tr)].concat(r.map((q) => [tr(q.nazev), A.cz(q.mn, q.mn % 1 ? 2 : 0), tr(q.jed), c[q.id] ? A.cz(c[q.id]) : '', c[q.id] ? A.cz(c[q.id] * q.mn) : '', tr(q.pozn)]))), A.soubor('_material.csv'), 'text/csv'); });
    const tiskPostup = sBednou((V) => {
      const r = materialV(V), kr = ST.postup(V), kl = 'tisk'; const s = A.scena(), o = s ? s.kroky(V.bed, V.n, kr.map((q) => (q.n.length ? q : { d: null })), 420, 320) : [], c = A.P().ceny, cena = soucet(r) > 0;
      $('tisk').innerHTML = `<div class="dok"><h1 data-i18n="ne">${esc(A.jmeno())}</h1><p>${V.bed.W} × ${V.bed.H} × ${V.bed.D} mm · ${V.n.ks} ks · ${A.dnes()}</p><h2>Materiál</h2><table><tr><th class="vl">Položka</th><th>Množství</th>${cena ? '<th>Cena</th>' : ''}<th class="vl">Poznámka</th></tr>${r.map((q) => `<tr><td class="vl">${esc(q.nazev)}</td><td>${mnozstvi(q)}</td>${cena ? `<td>${c[q.id] ? KC(c[q.id] * q.mn) : ''}</td>` : ''}<td class="vl">${esc(q.pozn)}</td></tr>`).join('')}${cena ? `<tr><td class="vl"><b>Celkem</b></td><td></td><td><b>${KC(soucet(r))}</b></td><td></td></tr>` : ''}</table><h2>Přířezy</h2><table><tr><th class="vl">Díl</th><th>Kusů</th><th>Délka</th><th>Šířka</th><th>Tloušťka</th></tr>${V.bed.dily.map((d) => `<tr><td class="vl">${esc(d.nazev)}</td><td>${d.ks * V.n.ks}</td><td>${F(d.delka, d.delka % 1 ? 1 : 0)}</td><td>${F(d.sirka, d.sirka % 1 ? 1 : 0)}</td><td>${F(d.tl, d.tl % 1 ? 1 : 0)}</td></tr>`).join('')}</table><h2>Postup stavby</h2><ol>${kr.map((q, i) => `<li><span>${i + 1}.</span><span>${esc(q.t)}</span>${o[i] ? `<img src="${o[i]}" alt="">` : ''}</li>`).join('')}</ol></div>`;
      let st = $('tiskStyl'); if (!st) { st = document.createElement('style'); st.id = 'tiskStyl'; document.head.appendChild(st); } st.textContent = '@page{size:A4 portrait;margin:14mm}'; setTimeout(() => window.print(), 150);
    });

    /* ============================================================ hledání návrhu ============================================================ */
    let beh = 0, nalezene = [];
    function hledej() {
      const c = (id) => parseFloat($(id).value), typy = $$('[data-ht]').filter((e) => e.checked).map((e) => e.dataset.ht); if (!typy.length) { Dialog.chyba('Vyberte aspoň jeden typ bedny.'); return; }
      const zad = { typy, f3: c('hF3'), L: c('hL'), fmin: c('hFmin'), prikon: c('hP'), objem: 1000, maxW: c('hW'), maxH: c('hH'), maxD: c('hD'), vaha: c('hVaha') / 100 }; if (!Object.values(zad).flat().every((x) => typeof x === 'string' || isFinite(x))) { Dialog.chyba('Vyplňte všechna pole zadání.'); return; }
      zad.objem = Math.min(1000, zad.maxW * zad.maxH * zad.maxD / 1e6); const vyb = $('hM').value, P = A.P(), N = A.N(), vse = vyb === 'ten' ? [A.menic(N)] : vyb === 'moje' ? P.menice : [...P.menice, ...PR.MENICE]; if (!vse.length) { Dialog.chyba('Zatím nemáte žádný vlastní reproduktor. Přidáte ho v nabídce Reproduktor.'); return; }
      const jde = (t) => t.xmax && t.pmax && t.vnejsi && t.hloubka && !R.menic(t, vz).chybi.length, vynech = vse.filter((t) => !jde(t)), g = NA.hledej(zad, vse.filter(jde), kopie(N), vz), muj = ++beh, pr = $('hPrubeh'); $('hStart').disabled = true; $('hStop').hidden = false; pr.hidden = false; pr.value = 0; $('hVysledky').innerHTML = '';
      const krok = () => { if (muj !== beh) return; const t0 = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t0 < 14); if (!r.done) { pr.value = r.value.hotovo; setTimeout(krok, 0); return; } konec(); vysledky(r.value, vynech); }; setTimeout(krok, 0);
    }
    function konec() { beh++; $('hStart').disabled = false; $('hStop').hidden = true; $('hPrubeh').hidden = true; }
    function vysledky(r, vynech) {
      nalezene = r.navrhy; const T = A.TYPY(), vl = new Set(A.P().menice.map((q) => q.id)), DUV = { hloubka: 'Žádná z beden nehraje dost hluboko. Povolte vyšší mez basu, nebo vyberte jiný reproduktor.', hlasitost: 'Žádná z beden nezahraje tak hlasitě, aniž by reproduktor překročil své meze. Snižte hlasitost, nebo zvedněte kmitočet, od kterého má hrát naplno.', rozmery: 'Bedny, které vyhoví zvukem, se nevejdou do zadaných rozměrů.', stavba: 'Bedny, které vyhoví zvukem, by se nedaly postavit nebo by v nátrubku foukalo.' };
      const po = vynech.length ? [`${tr('Vynecháno, chybí Xmax, zatížitelnost nebo rozměry:')} ${vynech.map((t) => t.nazev).join(', ')}`] : [];
      $('hVysledky').innerHTML = (nalezene.length ? `<h3 class="nad">Nalezené návrhy</h3>${nalezene.map((q, i) => `<div class="vysl"><div><b><span>${T[q.n.typ]}</span> <span>${F(q.V, q.V < 10 ? 1 : 0)} l</span></b><small><span${vl.has(q.ts.id) ? ' data-i18n="ne"' : ''}>${esc(q.ts.nazev)}</span>${q.ts.vzor ? ' · <span>vymyšlený vzor</span>' : ''}</small><small><span>${q.n.typ === 'pasmova' ? `hraje ${F(q.f3)}–${F(q.f3h)} Hz` : `bas do ${F(q.f3)} Hz`}</span> · <span>${q.vnejsi.map((x) => F(x)).join(' × ')} mm</span> · <span>stačí ${F(q.prikon, q.prikon < 10 ? 1 : 0)} W</span></small></div><button class="tl" data-vysl="${i}">➕ Přidat do porovnání</button></div>`).join('')}` : `<p>${DUV[Object.keys(r.duvody).reduce((a, b) => (r.duvody[b] > r.duvody[a] ? b : a), 'hloubka')]}</p>`) + po.map((x) => `<p class="pozn" data-i18n="ne">${esc(x)}</p>`).join('');
    }
    $('hStart').onclick = hledej; $('hStop').onclick = konec; $('dlgNajdi').addEventListener('close', konec);
    $('hVysledky').addEventListener('click', (e) => { const b = e.target.closest('[data-vysl]'); if (!b) return; const P = A.P(), q = nalezene[+b.dataset.vysl]; if (P.navrhy.length >= A.NEJVIC) { Dialog.chyba('Naráz jde porovnat nejvýš šest návrhů.'); return; } A.zmen(() => { const n = kopie(q.n); delete n.barva; n.kroky = ''; n.nazev = nazvi(n); P.navrhy.push(n); P.akt = P.navrhy.length - 1; A.barvy(P); }); b.disabled = true; b.textContent = 'Přidáno'; });

    const prikazy = {
      najdi: () => $('dlgNajdi').showModal(), csvMaterial, tiskPostup, dolad, vyhTabulka: () => A.zmen(() => { A.N().vyh.hodnoty = {}; }), mistoBedny: () => najdiMisto('bedna'), mistoPosluchace: () => najdiMisto('posluchac'),
      eqSchod: sBednou((V) => { const f = PS.stredSchodu(A.ohybNavrhu(V.n, V.ts, V.bed)); A.zmen(() => { const n = A.N(); n.prostor = 'volne'; n.eq.a = PS.vyrovnaniSchodu(f, 4); }); Dialog.info(`Basy pod ${F(f)} Hz jsou zvednuté o 4 dB. Zbytek obvykle dodá místnost.`); }),
      eqNic: () => A.zmen(() => { const n = A.N(); n.lt.je = false; for (const k in n.eq) n.eq[k].typ = ''; }),
      merUkazka: () => A.zmen(() => { const u = ME.ukazka(), o = { id: noveId() }; for (const k of KRIVKY) o[k.id] = { b: u[k.id].b.map((b) => b.map((x) => +x.toPrecision(5))), faze: 1, nazev: u[k.id].nazev }; A.P().mereni = o; const y = A.N().vyh; y.mereni = true; y.hodnoty = {}; y.dz = 0; }),
      merSmaz: async () => { if (await Dialog.potvrd('Odebrat naměřené křivky z projektu?', { ok: 'Odebrat' })) A.zmen(() => { const P = A.P(); P.mereni = null; for (const n of P.navrhy) n.vyh.mereni = false; }); },
    };
    return { normalizuj, prepni, srovnej, naladPropust, panel, odchylky, zMereni, mereniStranka, mistnostStranka, stavbaStranka, prikazy, nactiMereni, hledej };
  };
})();
