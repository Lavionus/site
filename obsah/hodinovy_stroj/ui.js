/* Hodinový stroj – ovládání stránky (formulář, projekty, chod, výkresy, výstupy). */
(function () {
  'use strict';
  const J = window.HSTROJ, G = J.G, W = window.HSTROJ_V, V = W.V, { TAU, ST } = G, f = J.f, $ = id => document.getElementById(id), qa = (s, e = document) => [...e.querySelectorAll(s)];
  const KLIC = 'webapp_hodinovy_stroj', KLIC_P = 'webapp_hodinovy_stroj_projekty', KLIC_D = 'webapp_hodinovy_stroj_denik', tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cti = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, pis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const ulozeno = cti(KLIC, null); let dilna = Object.assign({}, ulozeno && ulozeno.dilna); const uloz = () => pis(KLIC, { p, karta, dilna });
  let D = null;   // dílna: skříň, stavba, deník, rozbor, porovnání (ui_dilna.js)
  let p, M, hist = [], hi = -1, karta = 'stroj', bezi = !matchMedia('(prefers-reduced-motion: reduce)').matches, cele = false;
  const N = window.HSTROJ_NAHLED($('platno'));

  /* ---------- formulář ---------- */
  function formular() {
    const otevrene = new Set(['chod', 'krok']);
    $('panel').innerHTML = `<div class="pole siroke"><label for="f_nazev">Název návrhu</label><input id="f_nazev" maxlength="80"></div>` + J.SKUPINY.map(([g, n]) => `<details${otevrene.has(g) ? ' open' : ''} data-g="${g}"><summary>${n}</summary>` + J.SCHEMA.filter(s => s[1] === g).map(([k, , t, mn, mx, kr, j, , nap]) => {
      const vyber = Array.isArray(mn) || mn === 'rozpeti';
      return `<div class="pole${vyber && k !== 'rozpeti' ? ' siroke' : ''}"><label for="f_${k}">${t}</label><div class="vst">${vyber ? `<select id="f_${k}">${Array.isArray(mn) ? mn.map(([h, x]) => `<option value="${h}">${x}</option>`).join('') : ''}</select>` : `<input id="f_${k}" type="text" inputmode="decimal" class="${j ? 'sj' : ''}" data-krok="${kr}">${j ? `<span class="jedn">${j}</span>` : ''}`}</div>${nap ? `<small>${nap}</small>` : ''}</div>`;
    }).join('') + (g === 'chod' ? '<p class="napoveda" id="napChod"></p>' : '') + '</details>').join('');
    $('panel').addEventListener('change', e => { const k = e.target.id.slice(2); if (!e.target.id.startsWith('f_')) return; zmen({ [k]: e.target.value }); });
    $('panel').addEventListener('keydown', e => { const t = e.target; if (e.key === 'Enter' && t.tagName === 'INPUT') { t.blur(); t.focus(); } if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && t.dataset.krok) { e.preventDefault(); const x = parseFloat(t.value.replace(',', '.')), q = +t.dataset.krok * (e.shiftKey ? 10 : 1); if (Number.isFinite(x)) zmen({ [t.id.slice(2)]: Math.round((x + (e.key === 'ArrowUp' ? q : -q)) * 1000) / 1000 }); } });
  }
  function napln() {
    $('f_nazev').value = p.nazev;
    $('f_rozpeti').innerHTML = J.rozpetiMoznosti(p.N).map(m => `<option value="${m}">${m},5</option>`).join('');
    for (const [k, , , mn] of J.SCHEMA) { const e = $('f_' + k); e.value = Array.isArray(mn) || mn === 'rozpeti' ? String(p[k]) : String(p[k]).replace('.', ','); }
    for (const k of ['zamek']) $('f_' + k).closest('.pole').hidden = p.druh !== 'graham';
    for (const k of ['protizav', 'treni']) $('f_' + k).closest('.pole').hidden = p.natah !== 'huygens'; $('f_kladka').closest('.pole').hidden = p.natah === 'huygens'; $('f_sokl').closest('.pole').hidden = p.skrin !== 'stojaci';
    $('panel').querySelector('label[for=f_buben]').textContent = p.natah === 'huygens' ? 'Poloměr kladky na dně drážky' : 'Poloměr bubnu';
    $('napChod').textContent = `Perioda ${f(M.T, 4)} s vychází ze zubů. Na jinou délku kyvadla použijte 🔍 Hledat zuby.`;
  }
  /** Přepočítá model; pamet = zapsat do zpět/znovu. */
  function nastav(novy, pamet = true, srovnat = false) {
    const stary = M && M.p.cifernik + '|' + M.P1.a + '|' + M.osy.join(), r = J.normalizuj(novy); p = r.p; M = J.postav(p); N.skrin = D.skrin(M); N.model(M);
    if (r.hlaseni.length && pamet) Dialog.info(r.hlaseni.map(tr).join('\n'));
    if (pamet) { const s = JSON.stringify(p); if (hist[hi] !== s) { hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 100) hist.shift(); hi = hist.length - 1; } }
    $('btnZpet').disabled = hi <= 0; $('btnZnovu').disabled = hi >= hist.length - 1; uloz();
    nenatahuj(); napln(); udaje(); listyKlic = ''; vyberDil(N.vyber); if (srovnat || (N.sam && stary !== p.cifernik + '|' + M.P1.a + '|' + M.osy.join())) N.srovnej(cele ? 'cele' : 'stroj'); ukaz(karta); prekresli();
  }
  const prejmenovano = st => { if (p.nazev === st) return; D.prejmenuj(st, p.nazev); if (karta === 'denik' || karta === 'stavba') ukaz(karta); };
  const zmen = z => { const st = p.nazev; nastav(Object.assign({}, p, z)); if (z.nazev != null) prejmenovano(st); };
  const krokHist = d => { if (hi + d < 0 || hi + d >= hist.length) return; const st = p; hi += d; nastav(JSON.parse(hist[hi]), false); if (JSON.stringify(Object.assign({}, st, { nazev: p.nazev })) === JSON.stringify(p)) prejmenovano(st.nazev); };   // vrácení samotného názvu vrátí i deník
  function udaje() {
    const ky = M.kyvadlo, n = { ok: 0, mez: 0, chyba: 0 }; M.kontroly.forEach(k => n[k.stav]++);
    $('udaje').innerHTML = `<span>Perioda <b>${f(M.T, 3)} s</b></span><span>Kyvů za hodinu <b>${f(M.kyvu, 1).replace(/,0$/, '')}</b></span><span>Osa – střed čočky <b>${ky.chyba ? '–' : f(ky.x, 1) + ' mm'}</b></span><span>Chod na natažení <b>${f(M.pohon.hodin, 0)} h</b></span><button id="odznak" class="s-${M.stavKontrol}">${n.chyba ? `✕ Chyby: ${n.chyba}` : n.mez ? `⚠ Upozornění: ${n.mez}` : '✓ Kontrola bez výhrad'}</button>`;
    $('odznak').onclick = () => ukaz('kontrola');
  }

  /* ---------- záložky ---------- */
  function ukaz(k) {
    const zmena = k !== karta; karta = k; qa('[data-karta]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.karta === k)));
    const pl = k === 'stroj' || k === 'krok'; $('kStroj').hidden = !pl; $('kDily').hidden = k !== 'dily'; $('kVykresy').hidden = k !== 'vykresy'; $('kVypocty').hidden = k !== 'vypocty'; $('kKontrola').hidden = k !== 'kontrola'; $('kSkrin').hidden = k !== 'skrin'; $('kStavba').hidden = k !== 'stavba'; $('kDenik').hidden = k !== 'denik';
    qa('.jen-stroj').forEach(e => { e.hidden = k !== 'stroj'; }); $('graf').hidden = k !== 'krok'; if (k === 'krok') natahuji = null; $('faze').hidden = k !== 'krok' && !natahuji;
    if (pl) { const r = k === 'krok' ? 'krok' : 'stroj'; if (N.rezim !== r || zmena) { N.rezim = r; if (zmena && r === 'krok' && +$('rychlost').value >= 1) { $('rychlost').value = '0.25'; } else if (zmena && r === 'stroj' && +$('rychlost').value < 1) $('rychlost').value = '1'; N.velikost(); N.srovnej(cele ? 'cele' : 'stroj'); } $('karta').hidden = k === 'krok' || !N.vyber; if (k === 'krok') graf(); N.kresli(); }
    if (k === 'dily') dily(); if (k === 'vykresy') ukazList(); if (k === 'vypocty') vypocty(); if (k === 'kontrola') kontrola(); D.ukaz(k, zmena);
    uloz();
  }

  /* ---------- chod ---------- */
  let posl = 0, kyvPosl = null, zvuk = null, merBeh = 1, pomalu = 0;
  /** Rozlišení plátna: v klidu plné, za chodu menší, když počítač nestíhá (4K bez grafické karty). */
  function rozliseni(m) { if ((N.mer || 1) === m) return; N.mer = m; N.velikost(); }
  function hlidejPlynulost(ms) {
    if (ms > 1000) return; pomalu = Math.max(-20, Math.min(12, pomalu + (ms > 50 ? 1 : ms < 40 ? -1 : 0))); if (pomalu < 12 || $('platno').width < 2000) return;
    pomalu = 0; merBeh *= 0.7; rozliseni(merBeh);
  }
  const dnesS = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; };
  function tik(sudy) { try { zvuk.ctx.resume(); const c = zvuk.ctx, t = c.currentTime, b = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(); b.buffer = zvuk.sum; q.type = 'bandpass'; q.frequency.value = sudy ? 1900 : 1450; q.Q.value = 3; g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); b.connect(q).connect(g).connect(c.destination); b.start(t); b.stop(t + 0.08); } catch (e) { /* bez zvuku */ } }
  function snimek(t) {
    requestAnimationFrame(snimek); const ubeh = posl ? (t - posl) / 1000 : 0, dt = Math.min(0.1, ubeh), r = +$('rychlost').value; posl = t;   // skutečnou rychlostí hodiny doženou i dobu, kdy byla záložka skrytá
    if (bezi) N.sim += (r === 1 ? ubeh : dt) * r; if (karta !== 'stroj' && karta !== 'krok') return;
    if (natahuji) natahuj(dt); if (bezi || natahuji) { rozliseni(merBeh); hlidejPlynulost(ubeh * 1000); prekresli(); } else if (N.mer < 1) { merBeh = 1; rozliseni(1); prekresli(); }
  }
  /* natahování: závaží jede nahoru; s bubnem se hodiny o tu dobu opozdí, s nekonečným provazem jdou dál */
  let natahuji = null;
  function natahuj(dt) { const k = N.klesl(N.stroj()), q = natahuji, d = Math.min(k, dt * p.draha / 2.5 + 1); if (!q.hotovo) { N.zvednuto += d; if (k - d <= 1 || q.t > 4) q.hotovo = q.t; } q.t += dt; if (q.hotovo && q.t > q.hotovo + 5) nenatahuj(); }
  function nenatahuj() { natahuji = null; $('faze').hidden = karta !== 'krok'; }
  $('btnNatahnout').onclick = () => { const k = N.klesl(N.stroj()), hu = p.natah === 'huygens', s = M.pohon.natahKlic * k / p.draha; natahuji = { t: 0 }; if (k < p.draha * 0.02) { natahuji = { t: 0, hotovo: 0.01 }; $('faze').innerHTML = 'Závaží už je skoro nahoře, teď není co natahovat.'; $('faze').hidden = false; return; } if (!hu) N.zaklad -= s; $('faze').innerHTML = hu ? 'Závaží jde nahoru a <b>stroj jde dál</b>. Druhá polovina provazu pořád táhne za hnací kladku.' : `Než závaží vytočíte klíčem, kolo nic nežene. <b>Hodiny se opozdí</b> asi o ${f(s, 0)} s.`; $('faze').hidden = false; };
  function prekresli() {
    N.kresli(); const s = N.stroj(), c = ((N.casDne() % 86400) + 86400) % 86400, d = x => String(Math.floor(x)).padStart(2, '0'); $('cas').textContent = `${Math.floor(c / 3600)}:${d(c / 60 % 60)}:${d(c % 60 + 1e-6)}`;
    if (zvuk && kyvPosl != null && s.kyv !== kyvPosl && +$('rychlost').value <= 5) tik(s.kyv % 2); kyvPosl = s.kyv;
    if (karta === 'krok') { const x = document.getElementById('grafK'); if (x) { const u = ((N.sim / M.T + 0.25) % 1 + 1) % 1; x.setAttribute('transform', `translate(${40 + u * 940} 0)`); }
      const FAZE = { 'klid vstup': 'Zub stojí na klidové ploše vstupu', 'klid výstup': 'Zub stojí na klidové ploše výstupu', 'ráz vstup': 'Vstup vrací kolo zpátky', 'ráz výstup': 'Výstup vrací kolo zpátky', 'impuls vstup': 'Zub tlačí vstupní čelist', 'impuls výstup': 'Zub tlačí výstupní čelist', 'pád': 'Kolo volně padá na druhou čelist' };
      const h = `<b>${FAZE[s.faze]}</b><br>Kotva ${f(s.alfa / ST, 2)}°, kolo ${f(s.theta / ST % 360, 2)}°<div class="klic"><i style="background:#e2573b"></i>silová plocha${M.krok.druh === 'graham' ? '<br><i style="background:#2fae6b"></i>klidová plocha' : ''}</div>`; if ($('faze').innerHTML !== h) $('faze').innerHTML = h; }
  }
  function chod(b) { bezi = b; $('btnChod').textContent = b ? '⏸ Zastavit' : '▶ Spustit'; }
  $('btnChod').onclick = () => chod(!bezi);
  /** Posune stroj na stejné místo dalšího kyvu. */
  $('btnKyv').onclick = () => { chod(false); N.sim += M.T / 2; prekresli(); if (zvuk) tik(0); };
  $('btnTed').onclick = () => { N.zaklad = dnesS() - J.stav(M, N.sim).cas; prekresli(); };
  $('btnZvuk').onclick = () => { if (zvuk) { zvuk.ctx.close(); zvuk = null; } else { const A = window.AudioContext || window.webkitAudioContext; if (!A) return Dialog.info('Zvuk tu není k dispozici.'); const c = new A(), b = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; zvuk = { ctx: c, sum: b }; } $('btnZvuk').setAttribute('aria-pressed', String(!!zvuk)); $('btnZvuk').textContent = zvuk ? '🔊' : '🔈'; };
  $('rozloz').oninput = e => { N.roz = +e.target.value; if (N.sam) N.srovnej(N.sam); prekresli(); };
  $('btnCele').onclick = () => { cele = !cele; $('btnCele').setAttribute('aria-pressed', String(cele)); N.srovnej(cele ? 'cele' : 'stroj'); prekresli(); };
  $('btnSrovnat').onclick = () => { N.srovnej(cele ? 'cele' : 'stroj'); prekresli(); };
  qa('[data-vrstva]').forEach(b => { b.onclick = () => { const k = b.dataset.vrstva; N.v[k] = !N.v[k]; b.setAttribute('aria-pressed', String(N.v[k])); if (b.dataset.vrstva === 'skrin' && N.v.skrin && !cele) $('btnCele').click(); if (N.sam) N.srovnej(N.sam); prekresli(); }; });

  /* graf jedné periody */
  function graf() {
    const K = M.krok, X = u => 40 + u * 940, n = 400, A = [], B = [], th0 = K.stav(-0.25 * M.T, M.T).theta, H = 120, ya = a => 62 - a / K.A * 38; let mn = 1e9, mx = -1e9; const T = [];
    for (let i = 0; i <= n; i++) { const s = K.stav((i / n - 0.25) * M.T * 0.99999, M.T); T.push(s.theta - th0); mn = Math.min(mn, s.theta - th0); mx = Math.max(mx, s.theta - th0); A.push(`${X(i / n).toFixed(1)} ${ya(s.alfa).toFixed(1)}`); } T.forEach((v, i) => B.push(`${X(i / n).toFixed(1)} ${(102 - (v - mn) / (mx - mn) * 84).toFixed(1)}`));
    $('graf').innerHTML = `<svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none" role="img" aria-label="Průběh jedné periody"><line x1="40" x2="980" y1="62" y2="62" stroke="var(--border)"/><polyline points="${A.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/><polyline points="${B.join(' ')}" fill="none" stroke="var(--warn)" stroke-width="2" vector-effect="non-scaling-stroke"/><g id="grafK"><line y1="6" y2="112" stroke="var(--text)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></g></svg><div style="position:relative;margin-top:-118px;padding:0 12px;font-size:.74rem;display:flex;gap:14px;pointer-events:none"><span style="color:var(--accent)">natočení kotvy</span><span style="color:var(--warn)">natočení kola</span><span class="graf-tip" style="color:var(--text-muted)">tažením krokujete jednu periodu</span></div>`;
  }
  { const g = $('graf'); let t = false; const na = e => { const r = g.getBoundingClientRect(), u = Math.max(0, Math.min(0.9999, ((e.clientX - r.left) / r.width * 1000 - 40) / 940)), z = Math.floor(N.sim / M.T + 0.25); chod(false); N.sim = (z + u - 0.25) * M.T; prekresli(); }; g.addEventListener('pointerdown', e => { t = true; try { g.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } na(e); }); g.addEventListener('pointermove', e => t && na(e)); for (const k of ['pointerup', 'pointercancel']) g.addEventListener(k, () => { t = false; }); }

  /* plátno: posun, zvětšení, výběr */
  { const c = $('platno'), uk = new Map(); let roz = 0, ujeto = 0; const m = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('wheel', e => { e.preventDefault(); N.zoom(Math.exp(-e.deltaY * 0.0014), ...m(e)); N.kresli(); }, { passive: false });
    c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } uk.set(e.pointerId, m(e)); roz = 0; if (uk.size === 1) ujeto = 0; });
    c.addEventListener('pointermove', e => { const a = uk.get(e.pointerId); if (!a) return; const b = m(e); uk.set(e.pointerId, b); ujeto += Math.hypot(b[0] - a[0], b[1] - a[1]); if (ujeto < 4) return; N.tahni((b[0] - a[0]) / uk.size, (b[1] - a[1]) / uk.size); if (uk.size === 2) { const [q, w] = [...uk.values()], d = Math.hypot(q[0] - w[0], q[1] - w[1]); if (roz) N.zoom(d / roz, (q[0] + w[0]) / 2, (q[1] + w[1]) / 2); roz = d; } N.kresli(); });
    c.addEventListener('pointerup', e => { if (uk.size === 1 && ujeto < 4 && karta === 'stroj') { const q = N.trefa(...m(e)); vyberDil(q ? q.id : null); N.kresli(); } uk.delete(e.pointerId); roz = 0; }); c.addEventListener('pointercancel', e => { uk.delete(e.pointerId); roz = 0; });
    new ResizeObserver(() => { N.velikost(); if (N.sam) N.srovnej(N.sam); N.kresli(); }).observe($('plocha')); }
  function vyberDil(id) {
    N.vyber = id; const e = $('karta'), ku = id && M.kusovnik.find(k => k.id === id); if (!ku || karta !== 'stroj') { e.hidden = true; if (!ku) N.vyber = null; return; }
    const k = M.kola.find(q => q.id === id), pr = id === 'zh' ? M.kHod : id === 'kr' || id === 'n3' ? 1 : k ? M.prevody[k.i] : (p.natah === 'huygens' ? ['bu'] : ['ro', 'bu', 'za']).includes(id) ? M.prevody[0] : null, ot = pr ? 1 / Math.abs(pr) * p.N * M.T : 0;
    e.innerHTML = `<b>${ku.nazev}</b><br>${ku.rozmer}<br>${ku.pozn}${ot ? `<br>Jedna otáčka za ${ot >= 5400 ? f(ot / 3600, 1) + ' h' : ot >= 120 ? f(ot / 60, 1) + ' min' : f(ot, 1) + ' s'}` : ''}<br><button class="tl" id="kartaSvg">⬇️ SVG dílu</button>`; e.hidden = false; const t = W.tvary(M).find(q => q.id === id); $('kartaSvg').hidden = !t; $('kartaSvg').onclick = () => svgDil(id);
  }

  /* ---------- díly ---------- */
  function dily() {
    const T = W.tvary(M);
    $('kDily').innerHTML = `<h2 class="nadp">Díly k vyříznutí</h2><div class="dily">${T.map(t => { const b = V.obalTvaru(t), w = b[2] - b[0], h = b[3] - b[1], o = Math.max(w, h) * 0.04; return `<div class="dil"><button class="obr" data-ukaz="${t.id}" aria-label="${esc(t.nazev)}"><svg viewBox="${b[0] - o} ${-b[3] - o} ${w + 2 * o} ${h + 2 * o}" fill="none" stroke="currentColor" stroke-width="${Math.max(w, h) / 160}">${t.prvky.filter(q => !['osa', 'pomocna'].includes(q.s)).map(q => (q.k ? `<circle cx="${q.k[0]}" cy="${-q.k[1]}" r="${q.k[2]}"/>` : `<path d="${q.b.map((c, i) => (i ? 'L' : 'M') + c[0].toFixed(2) + ' ' + (-c[1]).toFixed(2)).join('')}${q.z ? 'Z' : ''}"/>`)).join('')}</svg></button><b>${t.nazev}</b><span>${f(w, 1)} × ${f(h, 1)} mm</span><button class="tl" data-svg="${t.id}">⬇️ SVG</button></div>`; }).join('')}</div>
      <h2 class="nadp">Kusovník</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Poz.</th><th>Díl</th><th>Ks</th><th>Materiál</th><th>Rozměr</th><th>Poznámka</th></tr></thead><tbody>${M.kusovnik.map(k => `<tr><td>${k.poz}</td><td>${k.nazev}</td><td>${k.ks}</td><td>${k.material}</td><td>${k.rozmer}</td><td>${k.pozn}</td></tr>`).join('')}</tbody></table></div><div id="narez"></div>`; D.narez($('narez'));
  }
  $('kDily').addEventListener('click', e => { const s = e.target.closest('[data-svg]'), u = e.target.closest('[data-ukaz]'); if (s) svgDil(s.dataset.svg); if (u) { ukaz('stroj'); vyberDil(u.dataset.ukaz.replace(/^r_.*/, 'ru')); N.kresli(); } });

  /* ---------- výpočty ---------- */
  function vypocty() {
    const ky = M.kyvadlo, po = M.pohon, K = M.krok, zn = (x, d = 1) => (x > 0 ? '+' : '') + f(x, d), tab = r => `<table class="tab">${r.map(([a, b]) => `<tr><td>${a}</td><td class="c"><b>${b}</b></td></tr>`).join('')}</table>`;
    const kar = (n, t, z = '') => `<section class="kar"><h2>${n}</h2>${t}${z ? `<p class="napoveda">${z}</p>` : ''}</section>`;
    $('kVypocty').innerHTML = '<div class="karty">' + kar('Čas ze zubů', tab([['Perioda (dva kyvy)', f(M.T, 5) + ' s'], ['Kyvů za hodinu', f(M.kyvu, 3)], ['Krokové kolo se otočí za', f(p.N * M.T, 3) + ' s'], ['Mezikolo se otočí za', f(p.N * M.T * p.z3 / p.n3 / 60, 2) + ' min'], ['Minutová ručka', `${p.z2} · ${p.z3} / (${p.n2} · ${p.n3}) = ${f(p.z2 * p.z3 / p.n2 / p.n3, 3)}`], ['Hodinová ručka', `${p.zm} · ${p.zh} / (${p.nc} · ${p.nm}) = ${f(p.zm * p.zh / p.nc / p.nm, 3)}`]]))
      + (ky.chyba ? kar('Kyvadlo', '<p class="s-chyba">S touto čočkou a tyčí kyvadlo tak rychle kývat nemůže.</p>') : kar('Kyvadlo', tab([['Osa – střed čočky', f(ky.x, 1) + ' mm'], ['Matematické kyvadlo', f(ky.Lt, 1) + ' mm'], ['Celá tyč', f(ky.delkaTyce, 0) + ' mm'], ['Hmotnost tyče', f(ky.mTyce * 1000, 0) + ' g'], ['Tíhové zrychlení', f(ky.g, 4) + ' m/s²'], ['Spodek čočky kývá do stran', `±${f(ky.vychylkaMm, 0)} mm`]]), 'Počítá se jako fyzické kyvadlo: tyč i čočka se svým momentem setrvačnosti a s vlivem výchylky na periodu. Hřídel, kotva a matice započtené nejsou.')
        + kar('Co chod rozhodí', tab([['Otočka matice nahoru', zn(Math.abs(ky.matice)) + ' s za den'], ['Ohřátí o 1 °C', zn(ky.teplo1, 2) + ' s za den'], ['Ohřátí o 10 °C', zn(ky.teplo10) + ' s za den'], ...(ky.vlhkost ? [['Dřevo zvlhne o 5 %', `${zn(ky.vlhkost[1])} až ${zn(ky.vlhkost[0])} s za den`]] : []), ['Výchylka větší o 0,5°', zn(ky.vychylka) + ' s za den'], ['O 100 m výš', zn(43200 * (J.tihove(p.sirka, p.vyska + 100) / ky.g - 1)) + ' s za den']]), ky.vlhkost ? 'Kladné číslo = hodiny jdou napřed. Vlhkost je hrubý odhad z celkového sesychání dřeva podél vláken 0,1–0,2 %; tyč proto nalakujte.' : 'Kladné číslo = hodiny jdou napřed.'))
      + kar('Závaží a chod', tab([['Doba chodu', `${f(po.hodin, 1)} h (${f(po.hodin / 24, 1)} dne)`], ['Závaží klesne za den', f(po.zaDen, 0) + ' mm'], ['Buben se otočí za', f(po.hodNaOtacku, 2) + ' h'], ['Otáček na natažení', f(po.otacek, 1)], ['Délka provazu', f(po.provaz / 1000, 2) + ' m'], po.huygens ? ['Při natahování', 'jdou dál'] : ['Natažení klíčem je zdrží', `asi ${f(po.natahKlic, 0)} s`], ['Moment na bubnu', f(po.moment, 3) + ' N·m'], ['Síla na zub hnacího kola', f(po.silaZubu, 1) + ' N'], ['Ohyb zubu (orientačně)', f(po.sigma, 1) + ' MPa']]), po.huygens ? 'Závaží i protizávaží visí na volných kladkách. Hnacím kolem otáčí polovina rozdílu jejich vah, závaží klesá poloviční rychlostí.' : p.kladka === 2 ? 'Provaz vede přes volnou kladku, závaží proto klesá poloviční rychlostí a táhne poloviční silou.' : '')
      + kar('Energie na jeden kyv', tab([['Dodá závaží', f(po.Ekyv * 1e6, 0) + ' µJ'], ...(ky.chyba ? [] : [['Ztratí kyvadlo', f(ky.ztrata * 1e6, 0) + ' µJ'], ['Nejmenší závaží podle odhadu', f(po.potreba, 1) + ' kg'], ['Rozumné pro první spuštění', `${f(po.potreba * 1.3, 1)} až ${f(Math.max(po.potreba * 1.3, po.nejvic * 0.9), 1)} kg`], ['Kyvadlo se rozkývá asi na', `±${f(po.rozkyv / ST, 1)}°`], ['Krok snese nejvýš', `±${f(M.snese / ST, 1)}°`]]), ['Síla na špičce krokového zubu', f(po.silaSpicky * 1000, 0) + ' mN']]), 'Těžší závaží kyvadlo víc rozkývá, dokud ztráty zase nedoženou příkon; moc těžké by kotvu dorazilo do kola. Odhad stojí na účinnosti a jakosti Q, které zadáváte vlevo. Q změříte: rozkývejte kyvadlo bez stroje a spočítejte celé periody, než výchylka klesne na polovinu. Q je přibližně 4,5násobek toho počtu.')
      + kar('Krok', tab([['Rozteč zubů', f(K.p / ST, 3) + '°'], ['Osa kotvy nad osou kola', f(K.D, 2) + ' mm'], ['Čelist široká', f(K.w * p.R, 2) + ' mm'], ['Volný pád', `${f(p.pad, 1)}° = ${f(K.padMm, 2)} mm`], ['Kotva pustí zub při', `±${f(K.b / ST, 2)}°`], ['Čelist zajede mezi zuby', f(K.hloubka, 2) + ' mm'], ...(K.druh === 'zpetny' ? [['Kolo se vrací o', f(K.raz / ST, 2) + '°']] : [])]))
      + `<section class="kar" style="grid-column:1/-1"><h2>Ozubení</h2><div class="tab-obal"><table class="tab"><thead><tr><th>Dvojice</th><th class="c">Zuby</th><th class="c">Modul</th><th class="c">Vzdálenost os</th><th class="c">Součinitel záběru</th><th class="c">Boční vůle</th><th class="c">Osy smí být blíž o</th></tr></thead><tbody>${M.dvojice.map(d => { const m = M.mereni[d.id]; return `<tr><td>${d.A.nazev} – ${d.B.nazev.toLowerCase()}</td><td class="c">${d.A.z} : ${d.B.z}</td><td class="c">${f(d.P.m, 2)} mm</td><td class="c">${f(d.P.a, 2)} mm</td><td class="c">${f(d.P.zaber, 2)}</td><td class="c">${f(m.zadni, 2)} mm</td><td class="c">${f(m.rezerva, 2)} mm</td></tr>`; }).join('')}</tbody></table></div></section></div>`;
  }

  /* ---------- kontrola ---------- */
  let mereniBezi = 0;
  function kontrola() {
    const zn = { ok: '✓', mez: '⚠', chyba: '✕' }, por = { chyba: 0, mez: 1, ok: 2 };
    $('kKontrola').innerHTML = `<ul class="kontroly">${M.kontroly.slice().sort((a, b) => por[a.stav] - por[b.stav]).map(k => `<li class="${k.stav}"><span class="s-${k.stav}">${zn[k.stav]}</span> <span>${k.text}</span>${k.detail ? `<small>${k.detail}</small>` : ''}</li>`).join('')}</ul>
      <h2 class="nadp">Důkladné měření</h2><p class="napoveda" style="max-width:900px">Rychlá kontrola výš měří jednu rozteč a jednu periodu. Tady se každé kolo protočí celou otáčku a krokové kolo projde zub po zubu; hledá se největší průnik obrysů, které jdou do šablon.</p><button class="tl hlavni-tl" id="btnMerit">🔬 Změřit celou otáčku</button><div class="prubeh" id="prubeh" hidden><i></i></div><div id="mereni"></div><div id="rozbor"></div>`; D.rozbor($('rozbor'));
    $('btnMerit').onclick = zmerit;
  }
  async function zmerit() {
    const beh = ++mereniBezi, m = M, ven = [], celkem = m.dvojice.length + 1; $('btnMerit').disabled = true; $('prubeh').hidden = false; const dal = async q => { if ($('prubeh')) $('prubeh').firstElementChild.style.width = 100 * q / celkem + '%'; await new Promise(r => setTimeout(r, 0)); return beh === mereniBezi && m === M && $('prubeh'); };
    for (let i = 0; i < m.dvojice.length; i++) { const d = m.dvojice[i], A = d.A.dv, B = d.B.dv, n = A.z * 12; let mn = Infinity, za = Infinity; for (let k = 0; k < n; k++) { const f1 = TAU * k / n, v = G.mezeraParu(A, B, d.P.a, f1, G.natoceniHnaneho(A.z, B.z, f1, 0, 1, d.P.vule, B.r)); mn = Math.min(mn, v.plus, v.minus, v.hlava); za = Math.min(za, Math.max(v.plus, v.minus)); if (k % 60 === 59 && !await dal(i + k / n)) return; } ven.push([`${d.A.nazev} – ${d.B.nazev.toLowerCase()}`, n, Math.max(0, -mn), za]); }
    const K = m.krok; let mx = 0, n = 0; for (let k = 0; k < K.N; k++) { for (let i = 0; i < 120; i++, n++) { const s = K.stav((k + (i + 0.41) / 120) * m.T, m.T); mx = Math.max(mx, G.prunikKroku(K, s.theta, s.alfa)); } if (!await dal(m.dvojice.length + k / K.N)) return; } ven.push(['Krokové kolo – kotva', n, mx, null]);
    await dal(celkem); $('btnMerit').disabled = false; $('mereni').innerHTML = `<div class="tab-obal"><table class="tab" style="max-width:900px"><thead><tr><th>Dvojice</th><th class="c">Měřených poloh</th><th class="c">Největší průnik</th><th class="c">Nejmenší boční vůle</th></tr></thead><tbody>${ven.map(([a, b, c, d]) => `<tr><td>${a}</td><td class="c">${b}</td><td class="c ${c > 0.03 ? 's-chyba' : 's-ok'}">${f(c, 4)} mm</td><td class="c">${d == null ? '–' : f(d, 3) + ' mm'}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- výkresy ---------- */
  let listyKlic = '', LISTY = [], SABL = [], iList = 0, okno = null; const dnes = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
  function pripravListy() { const k = JSON.stringify([p, dilna.desky]) + document.documentElement.lang; if (k === listyKlic) return; listyKlic = k; LISTY = W.vsechnyListy(M, D.kVykresum(), { datum: dnes() }); SABL = V.dlazdice(W.sablony(M)); $('vyberListu').innerHTML = `<optgroup label="${esc(tr('Výkresy'))}">${LISTY.map((l, i) => `<option value="${i}">${i + 1}. ${esc(tr(l.nazev))}</option>`).join('')}</optgroup><optgroup label="${esc(tr('Šablony 1 : 1'))}">${SABL.map((l, i) => `<option value="${LISTY.length + i}">${i + 1}/${SABL.length} ${esc(tr(l.nazev))}</option>`).join('')}</optgroup>`; }
  const listTed = () => LISTY[iList] || SABL[iList - LISTY.length];
  function ukazList(cely) { pripravListy(); iList = Math.max(0, Math.min(LISTY.length + SABL.length - 1, iList)); const l = listTed(); $('vyberListu').value = String(iList); $('listPred').disabled = !iList; $('listDalsi').disabled = iList === LISTY.length + SABL.length - 1; $('vykList').innerHTML = V.svg(l); $('vykList').setAttribute('aria-label', tr(l.nazev)); if (cely || !okno || okno.W !== l.W) okno = { x: 0, y: 0, k: 1, W: l.W, H: l.H }; umisti(); }
  function umisti() { const s = $('vykList').firstElementChild; if (!s) return; if (okno.k <= 1.001) okno.x = okno.y = 0; s.setAttribute('viewBox', `${okno.x} ${okno.y} ${okno.W / okno.k} ${okno.H / okno.k}`); s.removeAttribute('width'); s.removeAttribute('height'); }
  function zoomL(q, cx, cy) { const r = $('vykList').getBoundingClientRect(), m = k => Math.max(okno.W / k / r.width, okno.H / k / r.height), px = (cx == null ? r.left + r.width / 2 : cx) - r.left - r.width / 2, py = (cy == null ? r.top + r.height / 2 : cy) - r.top - r.height / 2, k = Math.max(1, Math.min(30, okno.k * q)), X = okno.x + okno.W / okno.k / 2 + px * m(okno.k), Y = okno.y + okno.H / okno.k / 2 + py * m(okno.k); okno.x = X - px * m(k) - okno.W / k / 2; okno.y = Y - py * m(k) - okno.H / k / 2; okno.k = k; umisti(); }
  { const e = $('vykList'), uk = new Map(); let roz = 0; e.addEventListener('wheel', x => { x.preventDefault(); zoomL(Math.exp(-x.deltaY * 0.0015), x.clientX, x.clientY); }, { passive: false }); e.addEventListener('pointerdown', x => { try { e.setPointerCapture(x.pointerId); } catch (y) { /* syntetická událost */ } uk.set(x.pointerId, [x.clientX, x.clientY]); roz = 0; }); e.addEventListener('pointermove', x => { const a = uk.get(x.pointerId); if (!a) return; uk.set(x.pointerId, [x.clientX, x.clientY]); const r = e.getBoundingClientRect(), m = Math.max(okno.W / okno.k / r.width, okno.H / okno.k / r.height); okno.x -= (x.clientX - a[0]) * m / uk.size; okno.y -= (x.clientY - a[1]) * m / uk.size; if (uk.size === 2) { const [q, w] = [...uk.values()], d = Math.hypot(q[0] - w[0], q[1] - w[1]); if (roz) zoomL(d / roz, (q[0] + w[0]) / 2, (q[1] + w[1]) / 2); roz = d; } umisti(); }); for (const k of ['pointerup', 'pointercancel']) e.addEventListener(k, x => { uk.delete(x.pointerId); roz = 0; }); e.addEventListener('dblclick', x => { if (okno.k > 1.01) { okno.k = 1; umisti(); } else zoomL(3, x.clientX, x.clientY); }); }
  $('vyberListu').onchange = e => { iList = +e.target.value; ukazList(true); }; $('listPred').onclick = () => { iList--; ukazList(true); }; $('listDalsi').onclick = () => { iList++; ukazList(true); }; $('listMin').onclick = () => zoomL(1 / 1.5); $('listMax').onclick = () => zoomL(1.5);

  /* ---------- výstupy ---------- */
  function stahni(data, jmeno, typ) { const b = data instanceof Blob ? data : new Blob([data], { type: typ }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = jmeno; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  const jmeno = pr => (p.nazev || 'hodinovy_stroj').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) + pr;
  const svgDil = id => stahni(W.svgDilu(W.tvary(M).find(t => t.id === id)), jmeno('_' + id + '.svg'), 'image/svg+xml');
  let slibP = null; const PISMO = 'LiberationSans-Regular.ttf';
  const pismo = () => (window.FONTY_JS && window.FONTY_JS[PISMO] ? Promise.resolve(window.FONTY_JS[PISMO]) : slibP || (slibP = new Promise(ok => { const s = document.createElement('script'); s.src = 'stitky_panely/fonty/' + PISMO + '.js'; s.onload = () => ok((window.FONTY_JS || {})[PISMO] || null); s.onerror = () => { slibP = null; ok(null); }; document.head.appendChild(s); })));
  async function pdf(co, pr, n) { try { if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.'); const pi = await pismo(); pripravListy(); const d = V.pdf(window.jspdf.jsPDF, co(), { pismo: pi, nazev: `${p.nazev} – ${tr(n)}` }); d.setProperties({ title: `${p.nazev} – ${tr(n)}`, creator: 'Hodinový stroj' }); stahni(d.output('blob'), jmeno(pr)); if (!pi) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.'); } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); } }
  /** Tisk: každý list je samostatná stránka v přesné velikosti (listy musí mít stejný formát, šablony se proto otočí). */
  function tiskni(ls) {
    const [w, h] = [Math.max(...ls.map(l => l.W)), Math.min(...ls.map(l => Math.min(l.W, l.H)))]; $('stranka').textContent = `@page{size:${w}mm ${h}mm;margin:0}`;
    $('tisk').innerHTML = ls.map(l => { const s = V.svg(l); return l.W < l.H ? s.replace(/<svg ([^>]*?)width="[^"]*" height="[^"]*" viewBox="[^"]*"([^>]*)>/, `<svg $1width="${l.H}mm" height="${l.W}mm" viewBox="0 0 ${l.H} ${l.W}"$2><g transform="translate(0 ${l.W}) rotate(-90)">`).replace(/<\/svg>$/, '</g></svg>') : s; }).join(''); window.print();
  }
  const VYST = {
    pdfPostup: () => pdf(() => LISTY.filter(l => l.nazev === 'Postup stavby'), '_postup.pdf', 'postup stavby'), pdfNarez: () => pdf(() => LISTY.filter(l => l.nazev === 'Nářezový plán na desky'), '_narez.pdf', 'nářezový plán'), pdfSkrin: () => pdf(() => LISTY.filter(l => l.nazev.startsWith('Skříň')), '_skrin.pdf', 'skříň'), dxfNarez: () => stahni(V.dxf(D.deskyTvary()), jmeno('_desky.dxf'), 'application/dxf'), tiskPostup: () => { pripravListy(); tiskni(LISTY.filter(l => l.nazev === 'Postup stavby')); },
    pdfSablony: () => pdf(() => SABL, '_sablony.pdf', 'šablony 1 : 1'), pdfVykresy: () => pdf(() => LISTY, '_vykresy.pdf', 'výkresy'),
    tiskSablony: () => { pripravListy(); tiskni(SABL); }, tiskVykresy: () => { pripravListy(); tiskni(LISTY); },
    dxf: () => stahni(V.dxf(W.tvary(M)), jmeno('_dily.dxf'), 'application/dxf'),
    svgVse: () => { const T = W.tvary(M); let x = 0, y = 0, h = 0; const pr = []; for (const t of T) { const b = V.obalTvaru(t), w = b[2] - b[0] + 8, v = b[3] - b[1] + 8; if (x + w > 900 && x) { x = 0; y += h; h = 0; } for (const q of t.prvky) if (!['osa', 'pomocna'].includes(q.s)) pr.push(q.k ? { k: [q.k[0] - b[0] + x, q.k[1] - b[3] - y, q.k[2]] } : { b: q.b.map(c => [c[0] - b[0] + x, c[1] - b[3] - y]), z: q.z }); x += w; h = Math.max(h, v); } stahni(W.svgDilu({ prvky: pr }), jmeno('_dily.svg'), 'image/svg+xml'); },
    csv: () => { const b = x => { const s = tr(String(x ?? '')); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; stahni('\ufeff' + [['Poz.', 'Díl', 'Ks', 'Materiál', 'Rozměr', 'Poznámka']].concat(M.kusovnik.map(k => [k.poz, k.nazev, k.ks, k.material, k.rozmer, k.pozn])).map(r => r.map(b).join(';')).join('\r\n'), jmeno('_kusovnik.csv'), 'text/csv'); },
    png: () => { if (karta !== 'krok') ukaz('stroj'); rozliseni(1); N.kresli(); $('platno').toBlob(b => stahni(b, jmeno('.png'))); },
  };
  $('nabVystup').addEventListener('click', e => { const b = e.target.closest('[data-vystup]'); if (b) VYST[b.dataset.vystup](); });
  $('listSvg').onclick = () => stahni(V.svg(listTed()), jmeno(`_list${iList + 1}.svg`), 'image/svg+xml'); $('listTisk').onclick = () => tiskni([listTed()]);

  /* ---------- projekty ---------- */
  function projekty() { const v = cti(KLIC_P, []); $('projekty').innerHTML = v.length ? '<div class="titulek">Moje projekty</div>' + v.map(q => `<div class="radek" data-i18n="ne"><button class="tl" data-nacti="${esc(q.id)}">${esc(q.p.nazev)}</button><button class="tl" data-smaz="${esc(q.id)}" title="${esc(tr('Smazat'))}" aria-label="${esc(tr('Smazat'))}">🗑</button></div>`).join('') : ''; }
  $('btnUlozit').onclick = async () => { const n = await Dialog.zeptej('Název projektu', p.nazev); if (!n) return; if (cti(KLIC_P, []).some(q => q.p.nazev === n) && !await Dialog.potvrd('Projekt s tímto názvem už existuje. Přepsat ho?')) return; zmen({ nazev: n }); const v = cti(KLIC_P, []), st = v.find(q => q.p.nazev === p.nazev); if (st) st.p = p; else v.unshift({ id: Date.now().toString(36), p }); if (pis(KLIC_P, v)) Dialog.info('Projekt je uložený.'); else Dialog.chyba('Uložení se nepovedlo, úložiště prohlížeče je plné.'); projekty(); };
  $('projekty').addEventListener('click', async e => { const a = e.target.closest('[data-nacti]'), b = e.target.closest('[data-smaz]'), v = cti(KLIC_P, []); if (a) { const q = v.find(x => x.id === a.dataset.nacti); if (q) nastav(q.p, true, true); } if (b && await Dialog.potvrd('Smazat uložený projekt?')) { pis(KLIC_P, cti(KLIC_P, []).filter(x => x.id !== b.dataset.smaz)); projekty(); } });
  $('btnNovy').onclick = () => nastav({}, true, true); $('btnExport').onclick = () => stahni(JSON.stringify(Object.assign({ typ: 'hodinovy_stroj', verze: 2, p }, D.doSouboru()), null, 1), jmeno('.json'), 'application/json'); $('btnImport').onclick = () => $('soubor').click();
  $('soubor').onchange = async e => { const s = e.target.files[0]; e.target.value = ''; if (!s) return; try { const q = JSON.parse(await s.text()); if (q.typ !== 'hodinovy_stroj' || !q.p) throw 0; nastav(q.p, true, true); D.zeSouboru(q); Dialog.info('Projekt je načtený.'); } catch (x) { Dialog.chyba('Tohle není projekt hodinového stroje.'); } };
  const zakoduj = () => { const o = { v: 2 }; for (const k of Object.keys(p)) if (p[k] !== J.VYCHOZI[k]) o[k] = p[k]; return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, dekoduj = s => { const o = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); return o.v ? o : Object.assign({}, J.VYCHOZI_V1, o); };   // odkaz bez verze počítal s prvními výchozími hodnotami
  $('btnOdkaz').onclick = async () => { const u = location.href.split('#')[0] + '#p=' + zakoduj(); try { await navigator.clipboard.writeText(u); Dialog.info('Odkaz je ve schránce.'); } catch (e) { await Dialog.zeptej('Odkaz na návrh', u); } };
  $('nabPredvolby').innerHTML = J.PREDVOLBY.map(v => `<button class="tl" data-pred="${v.id}">${v.nazev}<small>${v.popis}</small></button>`).join(''); $('nabPredvolby').addEventListener('click', e => { const b = e.target.closest('[data-pred]'); if (b) { const v = J.PREDVOLBY.find(q => q.id === b.dataset.pred); nastav(Object.assign({ nazev: tr(v.nazev) }, v.p), true, true); vyberDil(null); prekresli(); } });

  /* ---------- hledání zubů ---------- */
  const cisla = id => parseFloat($(id).value.replace(',', '.'));
  function hledej() {
    const co = $('hCo').value, x = cisla('hHodnota'), NN = Math.round(cisla('hN')), g = J.tihove(p.sirka, p.vyska), T = co === 'T' ? x : co === 'K' ? 7200 / x : TAU * Math.sqrt(x / 1000 / g) * J.kruhova(p.amplituda * ST), tol = +$('hTol').value, e = $('hVysledky');
    if (!(T > 0.4 && T < 4) || !(NN >= 20 && NN <= 60)) { e.innerHTML = '<p>Zadejte periodu mezi 0,4 a 4 s (kyvadlo zhruba 4 cm až 4 m) a 20 až 60 zubů krokového kola.</p>'; return; }
    const nMin = Math.max(6, Math.min(16, cisla('hNmin') || 8)), r = J.hledejChod({ N: NN, T, tol, presne: !tol, nMin, nMax: Math.max(12, nMin + 2), zMax: Math.max(40, Math.min(140, cisla('hZmax') || 96)), max: 30 });
    e.innerHTML = r.length ? `<table class="tab"><thead><tr><th>Minutové kolo : pastorek</th><th>Mezikolo : pastorek</th><th class="c">Perioda</th><th class="c">Kyvů za hodinu</th><th class="c">Kyvadlo</th><th></th></tr></thead><tbody>${r.map(q => `<tr><td>${q.z2} : ${q.n2}</td><td>${q.z3} : ${q.n3}</td><td class="c">${f(q.T, 4)} s</td><td class="c">${f(q.kyvu, 1)}</td><td class="c">${f(g * (q.T / J.kruhova(p.amplituda * ST) / TAU) ** 2 * 1000, 0)} mm</td><td><button class="tl" data-pouzij='${JSON.stringify({ N: NN, z2: q.z2, n2: q.n2, z3: q.z3, n3: q.n3 })}'>Použít</button></td></tr>`).join('')}</tbody></table>` : '<p>Nic nevyhovuje. Povolte větší odchylku, větší kola nebo jiný počet zubů krokového kola.</p>';
  }
  $('btnHledat').onclick = () => { $('hCo').value = 'T'; $('hHodnota').value = String(Math.round(M.T * 1e4) / 1e4).replace('.', ','); $('hN').value = p.N; hledej(); $('hRuc').innerHTML = `<table class="tab"><tbody>${J.hledejRuckove(8, 16, 60).slice(0, 8).map(q => `<tr><td>${q.nc} : ${q.zm}</td><td>${q.nm} : ${q.zh}</td><td><button class="tl" data-pouzij='${JSON.stringify({ nc: q.nc, zm: q.zm, nm: q.nm, zh: q.zh })}'>Použít</button></td></tr>`).join('')}</tbody></table>`; $('dlgHledat').showModal(); };
  $('dlgHledat').addEventListener('input', hledej); $('hCo').addEventListener('change', () => { const g = J.tihove(p.sirka, p.vyska), c = $('hCo').value; $('hHodnota').value = c === 'T' ? f(M.T, 4) : c === 'K' ? f(M.kyvu, 1) : f(g * (M.T / J.kruhova(p.amplituda * ST) / TAU) ** 2 * 1000, 0); hledej(); });
  $('dlgHledat').addEventListener('click', e => { const b = e.target.closest('[data-pouzij]'); if (b) { zmen(JSON.parse(b.dataset.pouzij)); $('dlgHledat').close(); } });
  $('btnPorovnat').onclick = () => D.porovnani();
  $('btnNapoveda').onclick = () => $('dlgNapoveda').showModal(); qa('dialog.okno').forEach(d => { d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-zavrit]')) d.close(); }); });

  /* ---------- nabídky a klávesy ---------- */
  let otevrena = null; const zavri = () => { if (otevrena) { otevrena.hidden = true; otevrena = null; } };
  qa('[data-nabidka]').forEach(b => { b.setAttribute('aria-haspopup', 'true'); b.addEventListener('click', e => { e.stopPropagation(); const n = $(b.dataset.nabidka), byla = otevrena === n; zavri(); if (byla) return; if (n.id === 'nabSoubor') projekty(); n.hidden = false; otevrena = n; const r = b.getBoundingClientRect(), q = n.getBoundingClientRect(); n.style.left = Math.max(6, Math.min(innerWidth - q.width - 6, r.left)) + 'px'; n.style.top = (r.bottom + q.height + 8 > innerHeight && r.top > q.height ? r.top - q.height - 4 : r.bottom + 4) + 'px'; }); });
  document.addEventListener('click', e => { if (otevrena && !(e.target.closest('.nabidka') && (e.target.closest('[data-vrstva]') || e.target.closest('[data-smaz]') || !e.target.closest('button')))) zavri(); });
  qa('[data-karta]').forEach(b => { b.onclick = () => ukaz(b.dataset.karta); }); $('btnZpet').onclick = () => krokHist(-1); $('btnZnovu').onclick = () => krokHist(1);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') zavri(); if (document.querySelector('dialog[open]')) return; const a = document.activeElement, pole = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'range';
    if ((e.ctrlKey || e.metaKey) && !pole && /^[zy]$/i.test(e.key)) { e.preventDefault(); krokHist(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1); return; } if (pole || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && !(a && /^(BUTTON|SUMMARY)$/.test(a.tagName))) { e.preventDefault(); chod(!bezi); } else if (e.key === 'ArrowRight' && !(a && a.type === 'range') && (karta === 'stroj' || karta === 'krok')) $('btnKyv').click(); else if (e.key === '0') $('btnSrovnat').click();
    else if (karta === 'vykresy' && (e.key === 'PageDown' || e.key === 'PageUp')) { e.preventDefault(); $(e.key === 'PageDown' ? 'listDalsi' : 'listPred').click(); }
  });

  /* ---------- start ---------- */
  D = window.HSTROJ_DILNA({ get p() { return p; }, get M() { return M; }, dilna, uloz, N, zmen, nastav, ukaz: k => ukaz(k), stahni, jmeno, tr, esc, cti, pis, KLIC_D, KLIC_P, vystup: k => VYST[k](), prekresli: () => prekresli(), cele: b => { if (cele !== b) $('btnCele').click(); } });
  formular(); let start = ulozeno && ulozeno.p || {}; const kot = location.hash.match(/#p=([\w-]+)/); if (kot) try { start = dekoduj(kot[1]); } catch (e) { setTimeout(() => Dialog.chyba('Odkaz je poškozený, otevírám poslední návrh.'), 0); }
  N.velikost(); nastav(start, true, true); N.zaklad = dnesS(); chod(bezi); if (ulozeno && !kot && /^(krok|dily|vykresy|vypocty|kontrola|skrin|stavba|denik)$/.test(ulozeno.karta)) ukaz(ulozeno.karta); prekresli(); requestAnimationFrame(snimek);
  window.HSTROJ_UI = { D, dekoduj, zakoduj, get p() { return p; }, get M() { return M; }, get listy() { pripravListy(); return { LISTY, SABL }; }, N, zmen, nastav, ukaz, chod, prekresli };
})();
