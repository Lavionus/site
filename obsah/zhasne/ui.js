/* Když zhasne – rozhraní stránky. Výpočty jsou v jadro.js, obrázek v dum.js, listy v tisk.js. */
(function () {
  'use strict';
  const Z = ZHASNE, e = ZHASNE_TISK.e, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], KLIC = 'webapp_zhasne';
  const klid = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ulozeno = {}; try { ulozeno = JSON.parse(localStorage.getItem(KLIC)) || {}; } catch (x) { ulozeno = {}; }
  const TEXTY = ['sraz1', 'sraz2', 'jistic', 'uzVoda', 'uzPlyn', 'zasoby', 'ean', 'zdravi'], text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const dnes = new Date(), VYCH = Object.assign({}, Z.VYCHOZI, { mesic: dnes.getMonth() + 1, tvenku: Z.TEPLOTY[dnes.getMonth()] });
  let d = ulozeno.d ? Z.ocisti(ulozeno.d) : Object.assign({}, VYCH), hotovo = new Set(Array.isArray(ulozeno.hotovo) ? ulozeno.hotovo.filter(x => typeof x === 'string') : []);
  const plan = { kontakty: (ulozeno.plan && Array.isArray(ulozeno.plan.kontakty) ? ulozeno.plan.kontakty : []).slice(0, 8).map(k => ({ jmeno: text(k && k.jmeno, 40), tel: text(k && k.tel, 24) })) };
  for (const k of TEXTY) plan[k] = text(ulozeno.plan && ulozeno.plan[k], 140);
  while (plan.kontakty.length < 3) plan.kontakty.push({ jmeno: '', tel: '' });
  const cas0 = v => typeof v === 'number' && isFinite(v) && v > 0 && v <= Date.now() + 6e4 ? v : 0;
  let ostro = { od: cas0(ulozeno.ostro && ulozeno.ostro.od), do_: cas0(ulozeno.ostro && ulozeno.ostro.do_), hotovo: ulozeno.ostro && Array.isArray(ulozeno.ostro.hotovo) ? ulozeno.ostro.hotovo.filter(x => typeof x === 'string') : [], platba: ulozeno.ostro && +ulozeno.ostro.platba || 0 };
  let zvuk = ulozeno.zvuk !== false, cizi = false, moje = null, zaloha = null, vysl = null, t = 0, proud = true, hraje = false, prepnuto = -99, vybrano = null, pohled = 'dum';
  function uloz() {
    try { localStorage.setItem(KLIC, JSON.stringify({ v: 1, d: cizi ? moje : zaloha || d, hotovo: [...hotovo], plan, ostro, zvuk })); }
    catch (x) { Dialog.chyba('Nastavení se nepodařilo uložit, úložiště prohlížeče je plné nebo vypnuté.'); }
  }
  let ulT = 0; const ulozPozdeji = () => { clearTimeout(ulT); ulT = setTimeout(uloz, 300); };
  addEventListener('pagehide', () => { if (ulT) { clearTimeout(ulT); uloz(); } });

  // ---------------------------------------------------------------- formulář
  const naplnVyber = (k, o, f = x => x.nazev || x) => { $(`select[data-k="${k}"]`).innerHTML = Object.keys(o).map(i => `<option value="${i}">${e(f(o[i]))}</option>`).join(''); };
  naplnVyber('obal', Z.OBALY); naplnVyber('stavba', Z.STAVBY); naplnVyber('topeni', Z.TOPENI); naplnVyber('voda', Z.VODY); naplnVyber('distributor', Z.DISTRIBUTORI, x => `${x.nazev} – ${x.kde}`);
  $('select[data-k="mesic"]').innerHTML = Z.MESICE.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
  $('select[data-k="hodina"]').innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i}">${i}:00</option>`).join('');
  $('#volTyp').innerHTML = Object.entries({ dum: '🏠 Dům', byt: '🏢 Byt', chata: '🛖 Chata' }).map(([k, n]) => `<button class="tl" data-typ="${k}">${n}</button>`).join('');
  $('#volCil').innerHTML = [[24, 'Jeden den'], [72, 'Tři dny'], [168, 'Týden']].map(([h, n]) => `<button class="tl" data-cil="${h}">${n}</button>`).join('');
  function formular() {
    for (const el of $$('#panel [data-k]')) { const v = d[el.dataset.k]; if (el.type === 'checkbox') el.checked = v; else if (el !== document.activeElement) el.value = v; }
    for (const b of $$('#volTyp .tl')) b.setAttribute('aria-pressed', b.dataset.typ === d.typ);
    for (const b of $$('#volCil .tl')) b.setAttribute('aria-pressed', +b.dataset.cil === d.cil);
    const jen = { byt: d.typ === 'byt', nekamna: d.topeni !== 'bez', kamna: Z.maKamna(d), pristroj: d.pristroj };
    for (const el of $$('[data-jen]')) el.hidden = !jen[el.dataset.jen];
  }
  function zmen(co) { d = Z.ocisti(Object.assign({}, d, co)); zaloha = null; prepocti(); if (!cizi) ulozPozdeji(); }
  $('#panel').addEventListener('input', ev => { const k = ev.target.dataset.k; if (!k || ev.target.tagName === 'SELECT') return; if (ev.target.type !== 'checkbox' && ev.target.value === '') return; zmen({ [k]: ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value }); });
  $('#panel').addEventListener('change', ev => {
    const k = ev.target.dataset.k; if (!k) return;
    if (ev.target.tagName !== 'SELECT') { ev.target.blur && ev.target.type === 'number' && formular(); return; }
    const c = /^(mesic|hodina)$/.test(k) ? +ev.target.value : ev.target.value; zmen(k === 'mesic' ? { mesic: c, tvenku: Z.TEPLOTY[c - 1] } : { [k]: c });
  });
  const TYPOVE = { dum: { plocha: 120, stavba: 'zdivo', obal: 'zateplen', topeni: 'plyn', voda: 'nevim', suchy: false }, byt: { plocha: 65, stavba: 'tezka', obal: 'zateplen', topeni: 'dalkove', voda: 'nevim', suchy: false }, chata: { plocha: 40, stavba: 'drevo', obal: 'puvodni', topeni: 'bez', voda: 'studna', suchy: true } };
  $('#volTyp').addEventListener('click', ev => { const b = ev.target.closest('[data-typ]'); if (b && b.dataset.typ !== d.typ) zmen(Object.assign({ typ: b.dataset.typ }, TYPOVE[b.dataset.typ], b.dataset.typ === 'chata' && !d.drevo ? { drevo: 3 } : {})); });
  $('#volCil').addEventListener('click', ev => { const b = ev.target.closest('[data-cil]'); if (b) zmen({ cil: +b.dataset.cil }); });

  // ---------------------------------------------------------------- přepočet a výpisy
  const osa = () => Math.max(72, d.cil);
  function prepocti() {
    vysl = Z.simuluj(d); if (t > osa()) t = osa(); vybrano = null;
    formular(); verdikt(); vydrze(); cinnosti(); seznamUdalosti(); chybi(); zadarmo(); graf(); $('#posuv').max = osa(); ukazCas();
    $('#clTau').textContent = Z.hod(Z.casova(d));
    scena.nastav(vysl).then(() => { odznaky(); jedenSnimek(); });
    if (pohled === 'plan') papir();
  }
  function verdikt() {
    const v = Z.verdikt(vysl), nej = v.kdo && Z.ZASOBY[v.kdo], dalsi = v.slabe.filter(k => k !== v.kdo).map(k => (n => n[0].toLowerCase() + n.slice(1))(Z.ZASOBY[k].nazev));
    $('#verdikt').className = v.splneno ? 'dobre' : v.hodin >= d.cil / 2 ? 'ujde' : 'spatne';
    $('#verdikt').innerHTML = `<div><span class="velkyText">${v.splneno ? 'Zvládnete to.' : `Bez pomoci vydržíte <b>${Z.doba(v.hodin)}</b>.`}</span>
      <span>${v.splneno ? nej ? `${v.hodin < Z.DELKA ? `Nejslabší místo je ${e(nej.dojde)}, a to vydrží ${Z.doba(v.hodin)}.` : ''}` : 'Nic důležitého nedojde ani za celý týden.' : `Jako první dojde ${e(nej.dojde)}.${dalsi.length ? ` Do cíle nestačí ani ${spoj(dalsi)}.` : ''}`}</span></div>
      ${zaloha ? '<button class="tl" id="tlVratit">↩ Vrátit moje skutečné zásoby</button>' : v.slabe.length ? '<button class="tl hlavni-tl" id="tlZkusit">Zkusit to se vším, co chybí</button>' : ''}`;
  }
  const spoj = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ani ' + a[a.length - 1];
  $('#verdikt').addEventListener('click', ev => {
    if (ev.target.id === 'tlVratit') { d = zaloha; zaloha = null; prepocti(); }
    if (ev.target.id === 'tlZkusit') { const z = d; for (let i = 0; i < 4; i++) { for (const c of Z.chybi(Z.simuluj(d))) if (c.zmena) d = Z.ocisti(Object.assign({}, d, c.zmena)); } prepocti(); zaloha = z; verdikt(); }
  });
  function vydrze() {
    const v = vysl.vydrz;
    $('#vydrze').innerHTML = Object.keys(Z.ZASOBY).filter(k => k in v).map(k => {
      const x = Z.ZASOBY[k], ok = v[k] >= d.cil, st = ok ? 'ok' : v[k] >= d.cil / 2 ? 'pul' : 'malo';
      return `<div class="vydrz ${st}"><span class="vyIk">${x.ikona}</span><span class="vyNaz">${x.nazev}</span><span class="vyDoba">${ok ? '✓ ' : ''}${Z.doba(v[k])}</span><span class="vyPruh"><i style="width:${Math.min(100, Math.max(v[k] > 0 ? 2 : 0, v[k] / d.cil * 100))}%"></i></span></div>`;
    }).join('');
  }
  const CINNOSTI = {
    aVoda: { co: 'Napustím vodu, dokud teče', kdy: () => vysl.casVody > 0 && vysl.casVody < Infinity, ne: () => vysl.casVody === 0 ? 'U vás přestane téct hned, na tohle nebude čas.' : 'U vás voda poteče dál.', mer: ['pitna', 'uzitkova'], jed: ['pitná voda', 'voda na WC'] },
    aMistnost: { co: 'Přestěhujeme se do jedné místnosti', mer: ['teplo'], jed: ['teplo'] },
    aZavreno: { co: 'Mrazák nikdo neotevře', mer: ['mrazak'], jed: ['mrazák'] },
    aSetrit: { co: 'Telefony přepneme do úsporného režimu', kdy: () => d.telefony > 0 && !d.auto, ne: () => d.auto ? 'Nabijete je v autě. Motor nesmí běžet v garáži.' : 'Žádný telefon jste nezadali.', mer: ['telefon'], jed: ['telefony'] }
  };
  function cinnosti() {
    $('#cinnosti').innerHTML = Object.entries(CINNOSTI).map(([k, c]) => {
      const jde = !c.kdy || c.kdy(); let zisk = '';
      if (jde) { const a = Z.simuluj(Object.assign({}, d, { [k]: true })).vydrz, b = Z.simuluj(Object.assign({}, d, { [k]: false })).vydrz; zisk = c.mer.map((m, i) => { const r = Math.min(168, a[m]) - Math.min(168, b[m]); return r >= .75 ? `${c.jed[i]} +${Z.hod(r)}` : ''; }).filter(Boolean).join(', '); }
      return `<label class="zas cin${jde ? '' : ' nejde'}"><input type="checkbox" data-c="${k}" ${d[k] ? 'checked' : ''} ${jde ? '' : 'disabled'}> <span>${c.co}<small>${jde ? zisk || 'tady se tím nic nezmění' : c.ne()}</small></span></label>`;
    }).join('');
  }
  $('#cinnosti').addEventListener('change', ev => { const k = ev.target.dataset.c; if (k) { zmen({ [k]: ev.target.checked }); const n = $(`[data-c="${k}"]`); n && n.focus(); } });
  const kdy = h => h === 0 ? 'hned' : h < 1 ? `${Math.round(h * 60)} min` : h <= 72 ? `${Z.cz(h, h < 6 ? 1 : 0)} h` : `${Z.cz(Math.floor(h / 24), 0)}. den`.replace(/^(\d+)/, m => +m + 1);
  function seznamUdalosti() {
    $('#udalosti').innerHTML = vysl.udalosti.map((u, i) => `<li class="ud ${u.druh}" data-i="${i}"><button data-t="${u.t}" title="Přeskočit na tuhle chvíli"><span class="udKdy">${kdy(u.t)}</span><span class="udIk">${u.ikona}</span><span><b>${e(u.nadpis)}</b><small>${e(u.text)}</small></span></button></li>`).join('');
  }
  $('#udalosti').addEventListener('click', ev => { const b = ev.target.closest('[data-t]'); if (!b) return; hraj(false); if (proud) vypni(); vybrano = vysl.udalosti[+b.parentNode.dataset.i]; nastavCas(+b.dataset.t, true); $('#scena').scrollIntoView({ block: 'nearest', behavior: klid ? 'auto' : 'smooth' }); });
  function chybi() {
    const c = Z.chybi(vysl);
    $('#chybi').innerHTML = c.length ? `<ul class="ukoly">${c.map(x => `<li><span class="ukIk">${x.ikona}</span><div><b>${e(x.co)}</b><p>${e(x.proc)}</p></div>${x.zmena ? `<button class="tl" data-mam="${x.id}">Už mám</button>` : `<input type="checkbox" data-hotovo="${x.id}" aria-label="Hotovo: ${e(x.co)}" ${hotovo.has(x.id) ? 'checked' : ''}>`}</li>`).join('')}</ul><button class="tl" id="tlKopie">📋 Zkopírovat jako nákupní seznam</button>`
      : `<p class="prazdno">Na ${Z.dobaCile(d)} máte doma všechno. Dvakrát do roka zkontrolujte data spotřeby a dobijte powerbanku.</p>`;
  }
  $('#chybi').addEventListener('click', async ev => {
    const m = ev.target.dataset.mam; if (m) { const x = Z.chybi(vysl).find(c => c.id === m); if (x) zmen(x.zmena); }
    if (ev.target.id === 'tlKopie') { const c = Z.chybi(vysl).map(x => '– ' + x.co).join('\n'); if (await kopiruj(c)) Dialog.info('Seznam je ve schránce.'); else await Dialog.zeptej('Zkopírujte si seznam', c); }
  });
  function zadarmo() {
    const z = Z.zadarmo(d);
    $('#zadarmo').innerHTML = `<ul class="ukoly">${z.map(x => `<li class="${hotovo.has(x.id) ? 'hotovo' : ''}"><label><input type="checkbox" data-hotovo="${x.id}" ${hotovo.has(x.id) ? 'checked' : ''}><div><b>${e(x.co)}</b><p>${e(x.proc)}</p></div></label></li>`).join('')}</ul>`;
  }
  $('#poDum').addEventListener('change', ev => { const h = ev.target.dataset.hotovo; if (!h) return; ev.target.checked ? hotovo.add(h) : hotovo.delete(h); ev.target.closest('li').classList.toggle('hotovo', ev.target.checked); ulozPozdeji(); });
  async function kopiruj(s) { try { await navigator.clipboard.writeText(s); return true; } catch (x) { return false; } }

  // ---------------------------------------------------------------- scéna
  const scena = ZHASNE_DUM.vytvor($('#platno'));
  const ODZNAKY = ['radiator', 'lednice', 'kohoutek', 'wc', 'telefon', 'vysilac', 'kamna'];
  function odznaky() {
    $('#odznaky').innerHTML = ODZNAKY.filter(k => k !== 'kamna' || Z.maKamna(d) && d.typ !== 'byt').map(k => { const [x, y] = scena.misto(k); return `<button data-kde="${k}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"></button>`; }).join(''); obnovOdznaky();
  }
  function stavMista(k) {
    const i = Z.idx(t), v = vysl.vydrz, zb = h => Z.cz(Math.max(0, h), 0);
    switch (k) {
      case 'radiator': return [`🌡️ ${Z.cz(proud ? d.tdoma : vysl.mistnost[i], 0)} °C`, !proud && vysl.mistnost[i] < Z.limitTepla(d), 'Teplota v obývané místnosti'];
      case 'lednice': { if (proud) return ['🧊 studí', false, 'Lednice a mrazák']; const l = v.lednice - t, m = v.mrazak - t; return l > 0 ? [`🧊 ještě ${zb(Math.ceil(l))} h`, false, 'Lednice'] : m > 0 ? [`❄️ ${m > 168 ? 'drží' : `ještě ${zb(Math.ceil(m))} h`}`, false, 'Mrazák'] : ['❄️ povolil', true, 'Mrazák']; }
      case 'kohoutek': return proud || vysl.tece[i] ? ['🚰 teče', false, 'Voda z kohoutku'] : [vysl.pitna[i] > 0 ? `💧 ${Z.cz(vysl.pitna[i], 0)} l` : '🚱 došla', vysl.pitna[i] <= 0, 'Zásoba pitné vody'];
      case 'wc': return proud || vysl.tece[i] ? [d.suchy ? '🪣' : '🚽', false, 'Záchod a mytí'] : vysl.uzitkova[i] > 0 ? [`🪣 ${Z.cz(vysl.uzitkova[i], 0)} l`, false, 'Voda na splachování'] : d.suchy ? ['🪣 došla', true, 'Voda na mytí'] : ['🚽 pytel', true, 'Záchod bez vody'];
      case 'telefon': return !d.telefony ? ['📱 –', false, 'Telefon'] : [`${vysl.telefon[i] > .15 || proud ? '🔋' : '🪫'} ${Math.round((proud ? 1 : vysl.telefon[i]) * 100)} %`, !proud && vysl.telefon[i] <= .02, 'Nabití telefonů i s powerbankou'];
      case 'vysilac': { const s = proud ? 1 : vysl.signal[i]; return [s > .75 ? '📶' : s > 0 ? '📶 slábne' : '📵', s <= 0, 'Mobilní signál']; }
      case 'kamna': return !proud && vysl.topi[i] ? ['🔥 topí', false, 'Kamna'] : proud || !Z.topiSe(d) && d.drevo > 0 ? ['🪵', false, 'Kamna'] : ['🪵 došlo', true, 'Kamna'];
    }
  }
  function obnovOdznaky() { for (const b of $$('#odznaky button')) { const [s, zle, co] = stavMista(b.dataset.kde); if (b.textContent !== s) b.textContent = s; b.classList.toggle('zle', zle); b.setAttribute('aria-label', `${co}: ${s}`); b.title = co; } rozestup(); }
  /* na malé obrazovce by se odznaky kryly – spodní se odsune pod horní a krajní zpátky do obrazu */
  function rozestup() {
    const W = $('#scena').clientWidth, H = $('#scena').clientHeight, hotove = []; if (!W) return;
    const b = $$('#odznaky button').filter(x => x.offsetWidth).map(x => ({ x, w: x.offsetWidth, h: x.offsetHeight, cx: parseFloat(x.style.left) / 100 * W, cy: parseFloat(x.style.top) / 100 * H })).sort((p, q) => p.cy - q.cy);
    for (const o of b) {
      const cx = Math.max(o.w / 2 + 4, Math.min(W - o.w / 2 - 4, o.cx)); let cy = o.cy;
      for (const p of hotove) if (Math.abs(p.cx - cx) < (p.w + o.w) / 2 + 2 && Math.abs(p.cy - cy) < (p.h + o.h) / 2 + 2) cy = p.cy + (p.h + o.h) / 2 + 2;
      cy = Math.min(H - o.h / 2 - 3, cy); hotove.push({ cx, cy, w: o.w, h: o.h });
      o.x.style.marginLeft = (cx - o.cx).toFixed(1) + 'px'; o.x.style.marginTop = (cy - o.cy).toFixed(1) + 'px';
    }
  }
  $('#odznaky').addEventListener('click', ev => { const k = ev.target.dataset.kde; if (!k) return; const u = vysl.udalosti.filter(x => x.kde === k), u0 = !proud && u.filter(x => x.t <= t).pop() || u[0]; if (u0) { vybrano = u0; tedKarta(); } else Dialog.info(`${ev.target.title}: na tomhle místě se za sedm dní nic nepokazí.`); });

  function tedKarta() {
    const u = vybrano || (!proud ? vysl.udalosti.filter(x => x.t <= t + 1e-6 && t - x.t < 14).pop() : null), k = $('#ted'); k.hidden = !u; if (!u) return;
    const bude = proud || u.t > t, kl = u.id + bude; if (k.dataset.k !== kl) { k.dataset.k = kl; k.className = u.druh; k.innerHTML = `<small>${u.t === 0 ? 'hned po výpadku' : `${bude ? 'za ' : 'po '}${h7(u.t, bude)}`}</small><b>${u.ikona} ${e(u.nadpis)}</b><p>${e(u.text)}</p>`; k.style.animation = 'none'; void k.offsetWidth; k.style.animation = ''; }
  }
  const h7 = (h, akuz) => { const n = Math.round(h); if (h < 2) return Z.cz(h) === "1" ? (akuz ? "1 hodinu" : "1 hodině") : `${Z.cz(h)} hodiny`; if (h < 48) return akuz ? Z.hod(h) : h < 6 && Math.round(h * 2) % 2 ? Z.hod(h) : `${n} hodinách`; const x = Math.round(h / 12) / 2; return akuz ? Z.doba(h) : `${Z.cz(x)} ${Number.isInteger(x) ? 'dnech' : 'dne'}`; };
  function ukazCas() {
    const h = Z.hodinaDne(d, t), den = Math.floor((d.hodina + t) / 24);
    $('#hodCas').textContent = `${Math.floor(h)}:${String(Math.floor(h % 1 * 60 + .001)).padStart(2, '0')}`;
    $('#hodDoba').textContent = proud ? 'proud jde' : t < 1 ? 'právě zhaslo' : `${den ? `${den + 1}. den, ` : ''}${Z.hod(t < 6 ? Math.floor(t * 2) / 2 : Math.floor(t), true)} bez proudu`;
    const p = $('#posuv'); p.value = t; p.setAttribute('aria-valuetext', `${Z.hod(t)} od výpadku`);
    $('#hlavniVypinac').hidden = !proud; $('#ovl').classList.toggle('off', proud); $('#scena').classList.toggle('potme', !proud);
    for (const li of $$('#udalosti .ud')) { const u = vysl.udalosti[+li.dataset.i]; li.classList.toggle('bylo', !proud && u.t <= t); }
    const vt = $('#vydrze'); vt.classList.toggle('sTed', !proud && t > 0 && t <= d.cil); vt.style.setProperty('--x', t / d.cil);
    const jz = $('#jezdec'); if (jz) jz.setAttribute('transform', `translate(${G.x(t)} 0)`);
    obnovOdznaky(); tedKarta();
  }
  function nastavCas(n, vyber) { t = Math.max(0, Math.min(osa(), n)); if (!vyber) vybrano = null; ukazCas(); jedenSnimek(); }

  // zvuk: cvaknutí jističe a doznívající lednice
  let ac = null;
  function cvak(zap) {
    if (!zvuk) return; try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const n = ac.currentTime + .02;
      for (const [o, f] of [[0, 900], [.045, 420]]) { const b = ac.createBuffer(1, ac.sampleRate * .05, ac.sampleRate), q = b.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.exp(-i / q.length * 9); const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f; g.gain.value = .9; s.connect(fl).connect(g).connect(ac.destination); s.start(n + o); }
      const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter(); o.type = 'sawtooth'; fl.type = 'lowpass'; fl.frequency.value = 240; o.connect(fl).connect(g).connect(ac.destination);
      if (zap) { o.frequency.setValueAtTime(20, n); o.frequency.exponentialRampToValueAtTime(50, n + .7); g.gain.setValueAtTime(.0001, n); g.gain.linearRampToValueAtTime(.05, n + .5); g.gain.linearRampToValueAtTime(.0001, n + 1.6); o.stop(n + 1.7); }
      else { o.frequency.setValueAtTime(50, n); o.frequency.exponentialRampToValueAtTime(14, n + 1.5); g.gain.setValueAtTime(.07, n); g.gain.linearRampToValueAtTime(.0001, n + 1.5); o.stop(n + 1.6); }
      o.start(n);
    } catch (x) { /* bez zvuku */ }
  }
  function vypni() { proud = false; prepnuto = performance.now() / 1000; t = 0; vybrano = null; cvak(false); ukazCas(); jedenSnimek(); }
  function zapni() { hraj(false); proud = true; prepnuto = performance.now() / 1000; t = 0; vybrano = null; cvak(true); ukazCas(); jedenSnimek(); }
  $('#hlavniVypinac').addEventListener('click', () => { vypni(); $('#tlHraj').focus({ preventScroll: true }); if (!klid) setTimeout(() => { if (!proud && t === 0) hraj(true); }, 3200); });
  $('#tlZapnout').addEventListener('click', zapni);
  $('#tlHraj').addEventListener('click', () => { if (proud) vypni(); if (!hraje && t >= osa()) t = 0; hraj(!hraje); });
  function hraj(z) { hraje = z; $('#tlHraj').textContent = z ? '⏸ Zastavit' : '▶ Pustit'; if (z) { vybrano = null; jedenSnimek(); } }
  $('#posuv').addEventListener('input', ev => { hraj(false); if (proud) vypni(); nastavCas(+ev.target.value); });

  /* Smyčka: přehrávání a přepínání plynule, jinak jen plápolání a vločky kolem 20 sn./s; mimo obrazovku stojí. */
  let bezi = 0, minuly = 0, kresleno = 0, videt = true, jednou = true;
  new IntersectionObserver(z => { videt = z[0].isIntersecting; if (videt) jedenSnimek(); }).observe($('#scena'));
  function jedenSnimek() { jednou = true; if (!bezi) bezi = requestAnimationFrame(krok); }
  function krok(ms) {
    const n = ms / 1000, dt = Math.min(.1, n - minuly); minuly = n; bezi = 0;
    if (pohled !== 'dum' || !videt || document.hidden) return;
    if (hraje) {
      const bliz = vysl.udalosti.some(u => u.t > t - .05 && u.t - t < .7 || t - u.t >= 0 && t - u.t < .9); t = Math.min(osa(), t + dt * (bliz ? .45 : 2.6)); if (t >= osa()) hraj(false); ukazCas();
    }
    const od = performance.now() / 1000 - prepnuto, ziv = hraje || od < 3;
    if (jednou || ziv || n - kresleno > .048) { scena.kresli(t, proud, od, klid ? 0 : n); kresleno = n; jednou = false; }
    if (!klid || ziv) bezi = requestAnimationFrame(krok);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) jedenSnimek(); });

  // ---------------------------------------------------------------- graf teploty s událostmi
  const G = { x: () => 0 };
  function graf() {
    const s = $('#graf'), w = $('#grafObal').clientWidth, v = 128; if (!w) return;
    const L = 34, P = 12, hor = 26, dol = v - 18, o = osa(), n = Z.idx(o); let mi = 99, ma = -99;
    for (let i = 0; i <= n; i++) { mi = Math.min(mi, vysl.T[i], vysl.Tven[i]); ma = Math.max(ma, vysl.mistnost[i], vysl.Tven[i]); }
    mi = Math.floor(mi / 5) * 5; ma = Math.ceil(ma / 5) * 5; const x = G.x = h => L + h / o * (w - L - P), y = c => dol - (c - mi) / (ma - mi) * (dol - hor); G.w = w; G.o = o; G.L = L; G.P = P;
    const cara = a => { let q = ''; for (let i = 0; i <= n; i += 2) q += `${i ? 'L' : 'M'}${x(i * Z.KROK).toFixed(1)} ${y(a[i]).toFixed(1)}`; return q; };
    let noci = '', od = null; for (let i = 0; i <= n; i++) { const tma = vysl.denni[i] < .35; if (tma && od === null) od = i; if ((!tma || i === n) && od !== null) { noci += `<rect x="${x(od * Z.KROK)}" y="${hor - 4}" width="${x(i * Z.KROK) - x(od * Z.KROK)}" height="${dol - hor + 4}" class="noc"/>`; od = null; } }
    let my = ''; const kr = ma - mi > 30 ? 10 : 5; for (let c = mi; c <= ma; c += kr) my += `<line x1="${L}" x2="${w - P}" y1="${y(c)}" y2="${y(c)}" class="mriz"/><text x="${L - 5}" y="${y(c) + 4}" text-anchor="end">${c}°</text>`;
    let mx = ''; for (let h = 0; h <= o; h += o > 72 ? 24 : w < 460 ? 24 : 12) mx += `<text x="${x(h)}" y="${v - 4}" text-anchor="${h ? h === o ? 'end' : 'middle' : 'start'}">${h ? `${h} h` : 'výpadek'}</text>`;
    let ik = '', posl = -99; for (const u of vysl.udalosti) { if (u.t > o || u.id === 'h72') continue; const X = x(u.t); if (X - posl > 21) { ik += `<text x="${Math.max(L + 6, Math.min(w - 12, X))}" y="15" class="ikona" text-anchor="middle">${u.ikona}</text>`; posl = X; } ik += `<line x1="${X}" x2="${X}" y1="19" y2="${hor - 2}" class="ryska"/>`; }
    const lim = Z.limitTepla(d), limY = y(lim), posD = y(vysl.T[n]), posV = y(vysl.Tven[n]); let lD = posD - 7, lV = posV + 14; if (lV > dol - 2) lV = posV - 7; if (Math.abs(lV - lD) < 13) lD = lV - 14;
    s.setAttribute('viewBox', `0 0 ${w} ${v}`); s.style.height = v + 'px';
    s.innerHTML = `${noci}${my}${lim > mi && lim < ma ? `<line x1="${L}" x2="${w - P}" y1="${limY}" y2="${limY}" class="limit"/>` : ''}<path d="${cara(vysl.Tven)}" class="venku"/><path d="${cara(vysl.T)}" class="doma"/><text x="${w - P - 2}" y="${lV}" text-anchor="end" class="popis">venku</text><text x="${w - P - 2}" y="${lD}" text-anchor="end" class="popis">doma</text>${mx}${ik}<g id="jezdec"><line y1="18" y2="${dol}" class="jezdec"/><circle cy="18" r="4" class="jezdec"/></g>`;
    const p = $('#posuv'); p.style.marginLeft = L - 8 + 'px'; p.style.width = w - L - P + 16 + 'px';
  }
  const hodGrafu = ev => { const b = $('#grafObal').getBoundingClientRect(); return Math.max(0, Math.min(G.o, (ev.clientX - b.left - G.L) / (G.w - G.L - G.P) * G.o)); };
  let tahne = false; const obal = $('#graf');
  obal.addEventListener('pointerdown', ev => { tahne = true; obal.setPointerCapture(ev.pointerId); hraj(false); if (proud) vypni(); nastavCas(Math.round(hodGrafu(ev) * 4) / 4); });
  obal.addEventListener('pointermove', ev => {
    const h = hodGrafu(ev), i = Z.idx(h), b = $('#grafBublina'); if (tahne) nastavCas(Math.round(h * 4) / 4);
    const hd = Z.hodinaDne(d, h); b.hidden = false; b.innerHTML = `<b>${Z.cz(h, 0)} h</b> (${Math.floor(hd)}:00)<br>doma ${Z.cz(vysl.T[i])} °C${vysl.mistnost[i] - vysl.T[i] > .3 ? `, v místnosti ${Z.cz(vysl.mistnost[i])} °C` : ''}<br>venku ${Z.cz(vysl.Tven[i])} °C`; b.style.left = Math.max(70, Math.min(G.w - 70, G.x(h))) + 'px';
  });
  for (const k of ['pointerup', 'pointercancel']) obal.addEventListener(k, () => { tahne = false; });
  obal.addEventListener('pointerleave', () => { $('#grafBublina').hidden = true; });
  new ResizeObserver(() => { const p = scena.velikost($('#scena').clientWidth); if (p) p.then(jedenSnimek); else jedenSnimek(); if (vysl) { graf(); ukazCas(); } }).observe($('#scena'));

  // ---------------------------------------------------------------- plán na papír
  function kontakty() { $('#kontakty').innerHTML = plan.kontakty.map((k, i) => `<div class="kontakt"><input class="vstup" data-kon="${i}" data-co="jmeno" maxlength="40" placeholder="jméno" aria-label="Jméno ${i + 1}" value="${e(k.jmeno)}"><input class="vstup" data-kon="${i}" data-co="tel" type="tel" maxlength="24" placeholder="telefon" aria-label="Telefon ${i + 1}" value="${e(k.tel)}"><button class="tl" data-smaz="${i}" title="Odebrat" aria-label="Odebrat ${i + 1}. kontakt">✕</button></div>`).join(''); $('#tlKontakt').hidden = plan.kontakty.length >= 8; }
  $('#planVlevo').addEventListener('input', ev => { const s = ev.target.dataset; if (s.p) plan[s.p] = ev.target.value; else if (s.kon) plan.kontakty[+s.kon][s.co] = ev.target.value; else return; ulozPozdeji(); papir(); });
  $('#planVlevo').addEventListener('click', ev => { const i = ev.target.dataset.smaz; if (i !== undefined) { plan.kontakty.splice(+i, 1); if (!plan.kontakty.length) plan.kontakty.push({ jmeno: '', tel: '' }); kontakty(); papir(); ulozPozdeji(); } if (ev.target.id === 'tlKontakt') { plan.kontakty.push({ jmeno: '', tel: '' }); kontakty(); $$('#kontakty [data-co="jmeno"]').pop().focus(); papir(); } });
  function listy() { return ($('#tiPlan').checked ? ZHASNE_TISK.plan(vysl, plan) : '') + ($('#tiKarty').checked ? ZHASNE_TISK.karty(vysl, plan) : '') + ($('#tiNakup').checked ? ZHASNE_TISK.nakup(vysl) : ''); }
  function papir() { const p = $('#papir'), h = listy(); p.innerHTML = h.replace(/<section class="list/g, '<div class="ramec"><section class="list').replace(/<\/section>/g, '</section></div>') || '<p class="tlumeny">Vyberte aspoň jeden list.</p>'; meritko(); vejdiSe(p); }
  /* dlouhé texty: písmo na listu se zmenšuje, dokud se obsah nevejde na jednu A4 (kartička do svého okénka) */
  function vejdiSe(kde) { for (const l of kde.querySelectorAll('.list:not(.karty),.karticka')) for (let f = 1; f > .6; f -= .03) { l.style.setProperty('--f', f.toFixed(2)); if (l.scrollHeight <= l.clientHeight + 1) break; } }
  function naTisk(h) { const t = $('#tiskovina'); t.innerHTML = h; t.classList.add('mereni'); vejdiSe(t); t.classList.remove('mereni'); }
  function meritko() { const w = $('#papir').clientWidth, k = Math.min(1, w / 794); $('#papir').style.setProperty('--k', k); }
  for (const i of ['#tiPlan', '#tiKarty', '#tiNakup']) $(i).addEventListener('change', papir);
  $('#tlTisk').addEventListener('click', () => { if (!listy()) return Dialog.info('Vyberte aspoň jeden list.'); window.print(); });
  addEventListener('beforeprint', () => { naTisk(listy() || ZHASNE_TISK.plan(vysl, plan)); });
  addEventListener('resize', () => { if (pohled === 'plan') meritko(); });

  // ---------------------------------------------------------------- právě nejde proud
  let ostroT = 0, offline = false;
  /* Uložení pro chvíle bez sítě: kdo přijde rovnou přes odkaz, nešel přes rozcestník a service worker ještě nemá. */
  async function ulozOffline() {
    if (!('serviceWorker' in navigator) || !window.caches || !location.protocol.startsWith('http')) return;
    try {
      await navigator.serviceWorker.register('../sw.js'); const r = await navigator.serviceWorker.ready; r.active.postMessage({ typ: 'dotahni', sada: 'zhasne' });
      const treba = ['zhasne.html', '../common.css', '../lista.css', '../theme.js', ...['zhasne.css', 'jadro.js', 'dum.js', 'tisk.js', 'ui.js', 'obr/podzim.webp'].map(x => 'zhasne/' + x)];
      for (let i = 0; i < 20 && !offline; i++) { offline = (await Promise.all(treba.map(x => caches.match(new URL(x, location.href).href)))).every(Boolean); if (!offline) await new Promise(ok => setTimeout(ok, 1000)); }
      if (offline && pohled === 'ostro' && !ostro.od) $('#osOffline').textContent = 'Stránka je v tomhle zařízení uložená a otevře se i bez internetu.';
    } catch (x) { /* soukromé okno apod. – stránka jede dál, jen bez uložení */ }
  }
  const dv = n => String(n).padStart(2, '0'), hm = ms => { const x = new Date(ms); return `${x.getHours()}:${dv(x.getMinutes())}`; };
  const zbyva = h => h <= 0 ? null : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.floor(h)} h ${dv(Math.floor(h % 1 * 60))} min`;
  function ostroVykresli() {
    const p = $('#poOstro'), dis = Z.DISTRIBUTORI[d.distributor], cisla = `<div class="cisla"><a href="tel:${dis.tel.replace(/ /g, '')}">📞 ${dis.nazev}<b>${dis.tel}</b></a><a href="tel:155">🚑 Záchranka<b>155</b></a><a href="tel:112">🆘 Tíseň<b>112</b></a></div>`;
    if (!ostro.od) { p.innerHTML = `<div class="ostro uvod"><h2>Vypadl proud?</h2><p>Tahle obrazovka je schválně černá, šetří baterii. Povede vás krok za krokem a pohlídá, kdy přestane být bezpečná lednice.</p><div class="tlacitka"><button class="velky" id="osTed">Vypadl právě teď</button><label class="pole">nebo v<input type="time" id="osCas" class="vstup"></label><button class="tl" id="osOd">Počítat od téhle chvíle</button></div>${cisla}<p class="tlumeny"><span id="osOffline">${offline ? 'Stránka je v tomhle zařízení uložená a otevře se i bez internetu.' : 'Stránka se do tohohle zařízení ještě neuložila, bez internetu se nemusí otevřít.'}</span> Kroky vycházejí z domácnosti, kterou máte zadanou ve Vyzkoušet.</p></div>`; return; }
    const konec = ostro.do_ || Date.now(), h = (konec - ostro.od) / 36e5, dd = Object.assign({}, d, { aZavreno: true }), m = Z.mrazakVydrz(dd), nah = d.distributor === 'pre' ? Z.C.nahradaPraha : Z.C.nahradaH;
    const lhuta = (ik, co, za, po, jak = 'ještě') => { const z = zbyva(za - h); return `<li class="${z ? za - h < 1 ? 'brzy' : '' : 'pryc'}"><span>${ik}</span><span>${co}</span><b>${z ? `${jak} ${z}` : po}</b></li>`; };
    if (ostro.do_) {
      const ok = h < Z.C.lednice;
      p.innerHTML = `<div class="ostro"><h2>Proud je zpátky</h2><p class="doba">Nešel ${h < 1 ? `${Math.max(1, Math.round(h * 60))} minut` : zbyva(h)}</p><ul class="lhuty"><li class="${ok ? '' : 'pryc'}"><span>🧊</span><span>Lednice</span><b>${ok ? 'jídlo je v pořádku' : 'projděte ji podle seznamu'}</b></li><li class="${h < m ? '' : 'pryc'}"><span>❄️</span><span>Mrazák</span><b>${h < m ? 'nejspíš drží' : 'zkontrolujte krystalky ledu'}</b></li></ul>
        <ol class="kroky">${['Obejděte sporák, žehličku a topidla, jestli něco nezůstalo zapnuté.', 'Zapínejte spotřebiče postupně, ne všechny naráz.', 'Pusťte vodu na pár minut, než ji budete pít, může být zakalená.', 'Dobijte powerbanky a doplňte, co jste spotřebovali.'].map(x => `<li>${x}</li>`).join('')}</ol>
        ${ok ? '' : potraviny()}${h > nah ? `<div class="nahrada"><h3>Máte nejspíš nárok na náhradu</h3><p>Výpadek trval přes ${nah} hodin. Do 60 dnů můžete distributora požádat o 10 % z roční platby za distribuci, nejvýš 6 000 Kč. Neplatí to třeba u živelní pohromy.</p><label class="pole vedle"><span>Roční platba za distribuci, Kč</span><input class="vstup" type="number" id="osPlatba" min="0" max="1000000" step="100" value="${ostro.platba || ''}"></label><p id="osNahrada"></p></div>` : ''}
        <button class="tl" id="osKonec">Zavřít tenhle výpadek</button></div>`; nahradaText(); return;
    }
    const k = Z.kroky(d).filter(x => h >= x.od && (h < x.do || ostro.hotovo.includes(x.id)) || x.od > h && x.od - h < 2), ted = k.filter(x => x.od <= h);
    p.innerHTML = `<div class="ostro"><p class="doba"><b>${h < 1 ? `${Math.floor(h * 60)} min` : zbyva(h)}</b> bez proudu <small>od ${hm(ostro.od)}</small></p>
      <ol class="kroky odskrt">${ted.map(x => `<li class="${ostro.hotovo.includes(x.id) ? 'hotovo' : ''}"><label><input type="checkbox" data-os="${x.id}" ${ostro.hotovo.includes(x.id) ? 'checked' : ''}><span><b>${e(x.co)}</b><small>${e(x.proc)}</small></span></label></li>`).join('')}</ol>
      <ul class="lhuty">${lhuta('🧊', 'Zavřená lednice chrání jídlo', Z.C.lednice, 'už ne, projděte ji')}${lhuta('❄️', 'Zavřený mrazák drží', m, 'zkontrolujte led')}${d.rozsah === 'velky' ? lhuta('📶', 'Mobilní signál nejspíš vydrží', Z.C.signalKonec, 'nejspíš je pryč') : ''}${lhuta('⚖️', 'Nárok na náhradu od distributora', nah, 'ano, až bude po všem', 'za')}</ul>
      ${h >= Z.C.lednice ? potraviny() : ''}${cisla}<div class="tlacitka"><button class="velky" id="osZpet">💡 Proud je zpátky</button><button class="tl" id="osKonec">Omyl, zrušit</button></div></div>`;
  }
  const potraviny = () => `<div class="potraviny"><h3>Lednice po čtyřech hodinách</h3><p>Podle čichu ani chuti se to nepozná, neochutnávejte.</p><div><ul><li class="hl">Když už není studené, vyhodit</li>${Z.POTRAVINY.filter(x => !x[2]).map(x => `<li>${x[0]} ${e(x[1])}</li>`).join('')}</ul><ul><li class="hl">Klidně nechat</li>${Z.POTRAVINY.filter(x => x[2]).map(x => `<li>${x[0]} ${e(x[1])}</li>`).join('')}</ul></div></div>`;
  function nahradaText() { const n = $('#osNahrada'); if (n) n.innerHTML = ostro.platba > 0 ? `To je <b>${Z.cz(Z.nahrada(ostro.platba), 0)} Kč</b>. Žádost má <a href="${Z.DISTRIBUTORI[d.distributor].web}" target="_blank" rel="noopener">distributor na webu</a>.` : 'Najdete ji v ročním vyúčtování elektřiny.'; }
  function ostroStart(od) { ostro = { od, do_: 0, hotovo: [], platba: 0 }; uloz(); ostroVykresli(); hlidejOstro(); $('#poOstro').scrollIntoView({ block: 'start' }); }
  $('#poOstro').addEventListener('click', async ev => {
    const i = ev.target.id; if (i === 'osTed') ostroStart(Date.now());
    if (i === 'osOd') { const v = $('#osCas').value; if (!v) return Dialog.info('Nejdřív zadejte čas, kdy proud vypadl.'); const [a, b] = v.split(':').map(Number), x = new Date(); x.setHours(a, b, 0, 0); if (x > Date.now()) x.setDate(x.getDate() - 1); ostroStart(+x); }
    if (i === 'osZpet') { ostro.do_ = Date.now(); uloz(); ostroVykresli(); scrollTo(0, 0); }
    if (i === 'osKonec' && (ostro.do_ || await Dialog.potvrd('Zrušit měření tohoto výpadku?'))) { ostro = { od: 0, do_: 0, hotovo: [], platba: 0 }; uloz(); ostroVykresli(); hlidejOstro(); }
  });
  $('#poOstro').addEventListener('change', ev => { const o = ev.target.dataset.os; if (!o) return; ostro.hotovo = ev.target.checked ? [...ostro.hotovo, o] : ostro.hotovo.filter(x => x !== o); ev.target.closest('li').classList.toggle('hotovo', ev.target.checked); uloz(); });
  $('#poOstro').addEventListener('input', ev => { if (ev.target.id === 'osPlatba') { ostro.platba = Math.max(0, +ev.target.value || 0); nahradaText(); ulozPozdeji(); } });
  function hlidejOstro() {
    clearInterval(ostroT); ostroT = 0; const b = $('[data-pohled="ostro"]'); b.classList.toggle('bezi', !!ostro.od && !ostro.do_);
    if (pohled === 'ostro' && ostro.od && !ostro.do_) ostroT = setInterval(() => { if (!document.hidden) { const a = document.activeElement, f = a && a.dataset && a.dataset.os, id = a && a.id; ostroVykresli(); const n = f ? $(`[data-os="${f}"]`) : id && document.getElementById(id); if (n) n.focus({ preventScroll: true }); } }, 20000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && pohled === 'ostro' && ostro.od && !ostro.do_) ostroVykresli(); });

  // ---------------------------------------------------------------- pohledy, odkaz, lišta
  function ukaz(p) {
    pohled = p; hraj(false); for (const [k, i] of Object.entries({ dum: '#poDum', plan: '#poPlan', ostro: '#poOstro', clanek: '#poClanek' })) $(i).hidden = k !== p;
    for (const b of $$('#pohledy .tl')) b.setAttribute('aria-pressed', b.dataset.pohled === p);
    document.body.classList.toggle('cerna', p === 'ostro'); scrollTo(0, 0);
    if (p === 'dum') { graf(); ukazCas(); jedenSnimek(); } if (p === 'plan') { kontakty(); papir(); } if (p === 'ostro') ostroVykresli(); hlidejOstro();
  }
  $('#pohledy').addEventListener('click', ev => { const b = ev.target.closest('[data-pohled]'); if (b) ukaz(b.dataset.pohled); });
  $('#tlPoslat').addEventListener('click', async () => { const u = new URL('zhasne.html', location.href); u.search = ''; u.hash = 'd=' + Z.naOdkaz(d); if (await kopiruj(u.href)) Dialog.info('Odkaz je ve schránce. Jsou v něm počty a zásoby, žádná jména ani telefony.'); else await Dialog.zeptej('Zkopírujte si odkaz', u.href); });
  function zvukTl() { const b = $('#tlZvuk'); b.textContent = zvuk ? '🔊' : '🔇'; b.setAttribute('aria-pressed', zvuk); }
  $('#tlZvuk').addEventListener('click', () => { zvuk = !zvuk; zvukTl(); uloz(); });
  $('#tlZnovu').addEventListener('click', async () => { if (await Dialog.potvrd('Vrátit domácnost do výchozího stavu? Kontakty a plán zůstanou.')) { zapni(); hotovo = new Set(); d = Object.assign({}, VYCH); zaloha = null; prepocti(); if (!cizi) uloz(); } });
  function zAdresy() {
    const m = /^#d=([\w-]+)$/.exec(location.hash); if (!m) return; const x = Z.zOdkazu(m[1]); history.replaceState(null, '', location.pathname + location.search);
    if (!x) return Dialog.chyba('Odkaz je poškozený, domácnost se z něj nedá načíst.');
    moje = cizi ? moje : zaloha || d; zaloha = null; cizi = true; d = x; const l = document.createElement('div'); l.id = 'cizi'; l.innerHTML = '<span>Prohlížíte domácnost z odkazu.</span><button class="tl hlavni-tl" id="ciPrevzit">Převzít jako moji</button><button class="tl" id="ciZpet">Zpět na moji</button>'; const st = $('#cizi'); if (st) st.remove(); $('#hlavni').prepend(l);
    l.addEventListener('click', ev => { if (ev.target.id === 'ciZpet') d = moje; else if (ev.target.id !== 'ciPrevzit') return; cizi = false; moje = null; zaloha = null; l.remove(); prepocti(); uloz(); });
  }
  addEventListener('hashchange', () => { zAdresy(); ukaz('dum'); prepocti(); });
  for (const el of $$('[data-p]')) el.value = plan[el.dataset.p];
  $('#zdroje').innerHTML = Z.ZDROJE.map(([n, u, c]) => `<li><a href="${u}" target="_blank" rel="noopener">${e(n)}</a>: ${e(c)}</li>`).join('');
  zvukTl(); zAdresy(); scena.velikost($('#scena').clientWidth); prepocti(); ukaz(ostro.od && !ostro.do_ ? 'ostro' : 'dum');
  if (document.readyState === 'complete') ulozOffline(); else addEventListener('load', ulozOffline);
  window.ZHASNE_UI = { stav: () => ({ d, t, proud, hraje, pohled, cizi, zaloha: !!zaloha, ostro, plan, hotovo: [...hotovo], vysl, videt }), nastavCas: n => nastavCas(n), zmen, vypni, zapni, ukaz, scena };
})();
