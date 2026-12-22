/* ============================================================
   papirove_zalozky/ui.js – ovládání stránky papirove_zalozky.html.
   Pole formuláře se na parametry váží atributem data-p="cesta.klíč",
   parametry zvoleného vzoru (data-vz) se staví ze schématu Z.VZORY.
   Kreslení a exporty SVG/DXF bere z krajky/vystup.js (KRAJKY_VYSTUP),
   PDF po listech z papirove_zalozky/vystup.js, rastr (nápis, vlastní
   silueta) ze stencil/jadro.js, písma z fonty/fonty.js.

   Stav:  p      – parametry návrhu (localStorage, historie, odkaz)
          extra  – co jádro neumí bez DOM: obrysy nápisu
          sada   – [{nazev, p, extra}] různé návrhy na jeden tisk
   ============================================================ */
(function () {
  'use strict';
  const Z = window.PAPZAL, V = window.KRAJKY_VYSTUP, VY = window.PAPZAL_VYSTUP, ST = window.STENCIL, G = Z.G;
  const $ = id => document.getElementById(id);
  const KLIC = 'webapp_papirove_zalozky', KLIC_SADA = 'webapp_papirove_zalozky_sada';
  const t = (s, par) => (window.I18N && I18N.t ? I18N.t(s, par) : s.replace(/\{(\w+)\}/g, (_, k) => (par && par[k] != null ? par[k] : '')));

  let p = Z.vychozi(), model = null, arch = null, sada = [];
  const extra = { napis: null };
  const zobraz = { meritko: true, mustek: true, kniha: false, arch: true };
  const tisk = { papir: '210x297', okraj: 10, zrcadlit: false, obrysy: false, uvod: true };
  try {
    const s = JSON.parse(localStorage.getItem(KLIC) || 'null');
    if (s && s.p) p = Z.dopln(s.p);
    if (s && s.zobraz) for (const k of Object.keys(zobraz)) if (typeof s.zobraz[k] === 'boolean') zobraz[k] = s.zobraz[k];
    if (s && s.tisk) {
      if (/^\d+x\d+$/.test(s.tisk.papir)) tisk.papir = s.tisk.papir;
      if (isFinite(+s.tisk.okraj)) tisk.okraj = Math.max(3, Math.min(30, +s.tisk.okraj));
      for (const k of ['zrcadlit', 'obrysy', 'uvod']) if (typeof s.tisk[k] === 'boolean') tisk[k] = s.tisk[k];
    }
  } catch (e) { /* poškozený stav – výchozí */ }
  try {
    const s = JSON.parse(localStorage.getItem(KLIC_SADA) || '[]');
    if (Array.isArray(s)) sada = s.filter(x => x && typeof x === 'object' && x.p).slice(0, Z.NEJVIC_KUSU).map(x => ({ nazev: String(x.nazev || '').slice(0, 80), p: Z.dopln(x.p), extra: overExtra(x.extra) }));
  } catch (e) { /* poškozená sada – prázdná */ }

  /* ---------- odkaz na návrh (#z=…) ---------- */
  function rozdil(a, b) {   // co se v a liší od výchozího b
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const o = {}; let neco = false;
      for (const k of Object.keys(a)) { const d = rozdil(a[k], b[k]); if (d !== undefined) { o[k] = d; neco = true; } }
      return neco ? o : undefined;
    }
    return JSON.stringify(a) === JSON.stringify(b) ? undefined : a;
  }
  const doB64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const zB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0)));
  let predOdkazem = null;   // rozpracovaný návrh z úložiště – po otevření odkazu se k němu jde vrátit přes Zpět
  function zOdkazu() {
    const m = /[#&]z=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return false;
    try { const novy = Z.dopln(JSON.parse(zB64(m[1]))); predOdkazem = JSON.stringify(p); p = novy; return true; } catch (e) { return false; }
  }
  const zOdkazuNacteno = zOdkazu();

  /* ---------- formulář ---------- */
  const moznosti = mapa => Object.entries(mapa).map(([h, n]) => `<option value="${h}">${n}</option>`).join('');
  $('pVrch').innerHTML = moznosti(Z.VRCHY);
  $('pKonec').innerHTML = moznosti(Z.KONCE);
  $('mKonec').innerHTML = moznosti(Object.fromEntries(Object.entries(Z.KONCE).filter(([k]) => k !== 'ocas' && k !== 'sikmy')));
  $('pOkraj').innerHTML = $('rHrana').innerHTML = moznosti(Z.OKRAJE);
  $('hMotiv').innerHTML = moznosti(Object.fromEntries(Object.entries(Z.MOTIVY).map(([k, m]) => [k, m.nazev])));
  $('vzor').innerHTML = moznosti(Object.fromEntries(Object.entries(Z.VZORY).map(([k, m]) => [k, m.nazev])));
  $('nSmer').innerHTML = moznosti(Z.SMERY);
  $('nStyl').innerHTML = moznosti(Z.STYLY_NAPISU);
  $('pRozmer').innerHTML = '<option value="">vlastní</option>' + moznosti(Z.ROZMERY);
  $('nabPredvolby').innerHTML = Z.PREDVOLBY.map((x, i) => `<button class="tl" data-predvolba="${i}">${x.nazev}</button>`).join('');
  if ([...$('papir').options].some(o => o.value === tisk.papir)) $('papir').value = tisk.papir;
  $('okrajTisku').value = tisk.okraj;
  $('tZrcadlit').checked = tisk.zrcadlit; $('tObrysy').checked = tisk.obrysy; $('tUvod').checked = tisk.uvod;
  // písma: latinková z katalogu webu, po skupinách
  (function () {
    const F = window.FONTY, sel = $('nPismo');
    if (!F || !F.KATALOG) { sel.innerHTML = '<option value="">systémové</option>'; return; }
    const skup = {};
    for (const f of F.KATALOG) if (!f.pismo || f.pismo === 'latinka') (skup[f.druh] = skup[f.druh] || []).push(f);
    const nazevDruhu = d => { const x = F.DRUHY && F.DRUHY[d]; return (x && (x.nazev || x)) || d; };
    sel.innerHTML = Object.entries(skup).map(([d, fs]) => `<optgroup label="${String(nazevDruhu(d)).split('"').join('')}">${fs.map(f => `<option value="${f.id}">${f.nazev}</option>`).join('')}</optgroup>`).join('');
  })();

  const ziskej = c => c.split('.').reduce((o, k) => o && o[k], p);
  const nastav = (c, v) => { const a = c.split('.'), posl = a.pop(); a.reduce((o, k) => o[k], p)[posl] = v; };
  const zeVstupu = el => {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number' || el.type === 'range') { const v = parseFloat(el.value); return isFinite(v) ? v : undefined; }
    return el.value;
  };

  function postavVzor() {
    const def = Z.VZORY[p.vzor].parametry, q = p.vzory[p.vzor];
    $('vzorParametry').innerHTML = def.map(d => {
      const id = 'vz_' + d.k;
      if (d.t === 'vyber') return `<div><label class="pop" for="${id}">${d.n}</label><select id="${id}" data-vz="${d.k}">${moznosti(d.m)}</select></div>`;
      if (d.t === 'ano') return `<label class="chk cele"><input type="checkbox" id="${id}" data-vz="${d.k}"> ${d.n}</label>`;
      if (d.t === 'posuv') return `<div class="cele"><label class="pop" for="${id}">${d.n}</label><input type="range" id="${id}" data-vz="${d.k}" min="${d.min}" max="${d.max}" step="${d.krok}"></div>`;
      return `<div><label class="pop" for="${id}">${d.n}</label><input type="number" id="${id}" data-vz="${d.k}" min="${d.min}" max="${d.max}" step="${d.krok}"></div>`;
    }).join('');
    for (const d of def) { const el = $('vz_' + d.k); if (d.t === 'ano') el.checked = !!q[d.k]; else el.value = q[d.k]; }
  }
  $('vzorParametry').addEventListener('input', e => {
    const el = e.target.closest('[data-vz]'); if (!el) return;
    const v = zeVstupu(el); if (v === undefined) return;
    p.vzory[p.vzor][el.dataset.vz] = v;
    prepocet();
  });

  let zdrojObr = null;   // {g, w, h} nahraný obrázek siluety (jen v paměti)
  function podminky() {
    const vlastni = p.hlava.motiv === 'vlastni', maHlavu = p.hlava.motiv !== 'zadny' && (!vlastni || !!p.hlava.vlastni);
    const kdy = { okraj: p.okraj !== 'rovny', hlava: maHlavu, otvor: p.otvor.ano, jazycek: p.jazycek.ano, napis: p.napis.ano, podlozka: p.podlozka.ano,
      vlastni, vlastniZdroj: vlastni && !!zdrojObr, vlastniData: vlastni && !!p.hlava.vlastni };
    document.querySelectorAll('[data-kdyz]').forEach(el => { el.hidden = !kdy[el.dataset.kdyz]; });
    document.querySelectorAll('[data-jen]').forEach(el => { el.hidden = !el.dataset.jen.split(' ').includes(p.druh); });
    $('vrchPozn').hidden = !maHlavu;
    $('pVrch').disabled = maHlavu;
    $('pRozmer').value = Z.ROZMERY[`${p.sirka}x${p.delka}`] ? `${p.sirka}x${p.delka}` : '';
    document.querySelectorAll('#druhy [data-druh]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.druh === p.druh)));
  }
  function doFormulare() {
    document.querySelectorAll('[data-p]').forEach(el => {
      const v = ziskej(el.dataset.p);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    [$('barva').value, $('podklad').value, $('barvaPod').value] = p.barvy;
    if (p.hlava.vlastni) $('vPata').value = p.hlava.vlastni.pata;
    postavVzor(); podminky();
  }
  document.querySelectorAll('[data-p]').forEach(el => el.addEventListener('input', () => {
    const v = zeVstupu(el); if (v === undefined) return;
    nastav(el.dataset.p, v);
    if (el.dataset.p === 'vzor') postavVzor();
    // totéž pole je ve víc kartách (šířka, konec) – srovnat ostatní
    document.querySelectorAll(`[data-p="${el.dataset.p}"]`).forEach(x => { if (x !== el && x.type !== 'checkbox') x.value = v; });
    podminky();
    prepocet(el.type === 'number' || el.tagName === 'SELECT');
  }));
  for (const [id, i] of [['barva', 0], ['podklad', 1], ['barvaPod', 2]]) $(id).addEventListener('input', () => { p.barvy[i] = $(id).value; prepocet(); });
  $('papir').addEventListener('input', () => { tisk.papir = $('papir').value; prepocet(true); });
  $('okrajTisku').addEventListener('input', () => { const v = parseFloat($('okrajTisku').value); if (isFinite(v)) { tisk.okraj = Math.max(3, Math.min(30, v)); prepocet(true); } });
  for (const [id, k] of [['tZrcadlit', 'zrcadlit'], ['tObrysy', 'obrysy'], ['tUvod', 'uvod']]) $(id).addEventListener('input', () => { tisk[k] = $(id).checked; uloz(); });
  $('pRozmer').addEventListener('input', () => {
    const m = /^(\d+)x(\d+)$/.exec($('pRozmer').value); if (!m) return;
    p.sirka = +m[1]; p.delka = +m[2]; doFormulare(); prepocet(true);
  });

  /* ---------- nápis: písmo → maska na plátně → můstky → obrysy v mm ---------- */
  function overExtra(x) {   // obrysy nápisu ze sady v localStorage
    const g = x && x.napis;
    if (!g || !(g.w > 0) || !(g.h > 0)) return { napis: null };
    const cesty = a => (Array.isArray(a) ? a : []).filter(c => Array.isArray(c) && c.length > 1 && c.length < 5000 && c.every(b => Array.isArray(b) && isFinite(b[0]) && isFinite(b[1]))).slice(0, 400);
    return { napis: { w: +g.w, h: +g.h, diry: cesty(g.diry), kresba: cesty(g.kresba) } };
  }
  let napisKlic = '';
  async function pripravNapis() {
    const n = p.napis, text = String(n.text || '').trim();
    if (!n.ano || !text || !ST) { extra.napis = null; napisKlic = ''; return; }
    const klic = JSON.stringify([text, n.pismo, n.velikost, n.smer, n.styl, p.mustek]);
    if (klic === napisKlic) return;
    let rodina = 'sans-serif';
    try { if (window.FONTY && n.pismo) rodina = '"' + (await FONTY.rodina(n.pismo)) + '", sans-serif'; } catch (e) { /* písmo se nenačetlo – systémové */ }
    const vel = Math.max(3, Math.min(60, +n.velikost || 9));
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    let S = 14;   // px na mm
    const font = px => `${px}px ${rodina}`;
    x.font = font(vel * S);
    let sirka = x.measureText(text).width;
    if (sirka > 3600) { S *= 3600 / sirka; x.font = font(vel * S); sirka = x.measureText(text).width; }
    const pad = Math.ceil(vel * S * 0.6) + 4, w = Math.ceil(sirka) + 2 * pad, h = Math.ceil(vel * S * 1.5) + 2 * pad;
    c.width = w; c.height = h;
    x.font = font(vel * S); x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
    x.fillText(text, pad, pad + vel * S * 1.1);
    const d = x.getImageData(0, 0, w, h).data;
    let m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
    if (n.styl === 'vyrez') {
      const sPx = Math.max(3, Math.max(0.8, +p.mustek || 1.6) * S);
      const mosty = ST.navrhniMustky(m, w, h, { sirka: sPx, naOstrov: 1, smer: 'nejkratsi' });
      m = ST.aplikujMustky(m, w, h, mosty);
    }
    const obrysy = ST.vektorizuj(m, w, h, { eps: 0.6, vyhlazeni: 1 }).obrysy.filter(o => o.length > 2);
    if (!obrysy.length) { extra.napis = null; napisKlic = klic; return; }
    const b = G.meze(obrysy), cx = b.cx, cy = b.cy;
    const R = ([px, py]) => { const X = (px - cx) / S, Y = (py - cy) / S; return n.smer === 'nahoru' ? [Y, -X] : n.smer === 'dolu' ? [-Y, X] : [X, Y]; };
    const zaokr = c2 => c2.map(q => { const r = R(q); return [Math.round(r[0] * 100) / 100, Math.round(r[1] * 100) / 100]; });
    const polys = obrysy.map(zaokr), svisle = n.smer !== 'vodorovne';
    extra.napis = { w: (svisle ? b.h : b.w) / S, h: (svisle ? b.w : b.h) / S, diry: n.styl === 'vyrez' ? polys : [], kresba: n.styl === 'kresba' ? polys.map(c2 => c2.concat([c2[0]])) : [] };
    napisKlic = klic;
  }

  /* ---------- vlastní silueta: obrázek → práh → největší kus → obrys ---------- */
  function obkresli() {
    if (!zdrojObr || !ST) return false;
    const { g, w, h } = zdrojObr, prah = +$('vPrah').value || 128, inv = $('vInv').checked;
    let m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = (g[i] < prah) !== inv ? 1 : 0;
    m = ST.vyhladMasku(m, w, h, +$('vHlad').value || 0);
    const k = ST.komponenty(m, w, h, 1, true);
    if (!k.pocet) return false;
    let nej = 0; for (let i = 1; i < k.pocet; i++) if (k.plochy[i] > k.plochy[nej]) nej = i;
    if (k.plochy[nej] < 60) return false;
    for (let i = 0; i < m.length; i++) m[i] = k.stitky[i] === nej ? 1 : 0;
    const ob = ST.obal(m, w, h, 2);
    let eps = 0.8, obrysy;
    for (let pokus = 0; pokus < 4; pokus++, eps *= 1.6) {
      obrysy = ST.vektorizuj(ob.maska, ob.w, ob.h, { eps, vyhlazeni: 1 }).obrysy.filter(o => o.length > 2);
      if (obrysy.reduce((s, o) => s + o.length, 0) < 1400) break;
    }
    if (!obrysy.length) return false;
    obrysy.sort((a, b) => Math.abs(G.plochaZn(b)) - Math.abs(G.plochaZn(a)));
    const vnejsi = obrysy[0], b = G.meze([vnejsi]), Hh = b.h || 1;
    const N = c => c.flatMap(([x, y]) => [Math.round((x - b.cx) / Hh * 1000), Math.round((y - b.y0) / Hh * 1000)]);
    const diry = obrysy.slice(1).filter(o => { const q = G.meze([o]); return Math.min(q.w, q.h) >= 0.022 * Hh && Math.abs(G.plochaZn(o)) >= (0.022 * Hh) ** 2; }).slice(0, 40);
    const v = Z.vlastniPata({ p: [N(vnejsi)], d: diry.map(N), pata: +$('vPata').value || 0.93 }, +$('vPata').value || 0.93);
    if (!v) return false;
    p.hlava.vlastni = v;
    return true;
  }
  function nactiObrazek(soubor) {
    return new Promise((hotovo, chyba) => {
      const url = URL.createObjectURL(soubor), img = new Image();
      img.onload = () => {
        try {
          const k = Math.min(1, 640 / Math.max(img.naturalWidth || 640, img.naturalHeight || 640)), w = Math.max(8, Math.round((img.naturalWidth || 640) * k)), h = Math.max(8, Math.round((img.naturalHeight || 640) * k));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
          const g = ST.sedotisk(x.getImageData(0, 0, w, h).data, w, h);
          $('nahledObr').src = c.toDataURL('image/png'); $('nahledObr').hidden = false;
          hotovo({ g, w, h });
        } catch (e) { chyba(e); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); chyba(new Error('obrázek nejde přečíst')); };
      img.src = url;
    });
  }
  $('souborObr').addEventListener('change', async () => {
    const s = $('souborObr').files[0]; $('souborObr').value = '';
    if (!s) return;
    try {
      zdrojObr = await nactiObrazek(s);
      // práh podle Otsua; tmavý okraj obrázku = světlá silueta na tmavém pozadí
      const { g, w, h } = zdrojObr, prah = Math.max(10, Math.min(245, Math.round(ST.otsu(ST.histogram(g)))));
      let tmave = 0, okraj = 0;
      for (let i = 0; i < w; i++) { okraj += 2; if (g[i] < prah) tmave++; if (g[(h - 1) * w + i] < prah) tmave++; }
      for (let j = 0; j < h; j++) { okraj += 2; if (g[j * w] < prah) tmave++; if (g[j * w + w - 1] < prah) tmave++; }
      $('vPrah').value = prah; $('vInv').checked = tmave > okraj * 0.6;
      if (!obkresli()) { zdrojObr = null; $('nahledObr').hidden = true; podminky(); return Dialog.chyba('V obrázku jsem nenašel žádný tvar. Zkuste černou siluetu na bílém pozadí.'); }
      p.hlava.motiv = 'vlastni'; doFormulare(); prepocet(true);
    } catch (e) { Dialog.chyba('Obrázek se nepodařilo načíst.'); }
  });
  for (const id of ['vPrah', 'vHlad', 'vInv']) $(id).addEventListener('input', () => { if (obkresli()) prepocet(); });
  $('vPata').addEventListener('input', () => {
    const v = Z.vlastniPata(p.hlava.vlastni, +$('vPata').value);
    if (v) { p.hlava.vlastni = v; prepocet(); }
  });

  /* ---------- historie (zpět / znovu) ---------- */
  const hist = { zpet: [], vpred: [], posledni: JSON.stringify(p), casovac: 0 };
  if (predOdkazem && predOdkazem !== hist.posledni) hist.zpet.push(predOdkazem);
  const tlacitkaHistorie = () => { $('btnZpet').disabled = !hist.zpet.length; $('btnZnovu').disabled = !hist.vpred.length; };
  function zaznam() {
    clearTimeout(hist.casovac);
    const s = JSON.stringify(p);
    if (s === hist.posledni) return;
    hist.zpet.push(hist.posledni); if (hist.zpet.length > 80) hist.zpet.shift();
    hist.vpred = []; hist.posledni = s; tlacitkaHistorie();
  }
  function krokHistorie(z, kam) {
    zaznam();
    if (!z.length) return;
    kam.push(hist.posledni); hist.posledni = z.pop();
    p = Z.dopln(JSON.parse(hist.posledni)); tlacitkaHistorie(); doFormulare(); prepocet(true, true);
  }

  /* ---------- výpočet ---------- */
  const papir = () => { const [w, h] = tisk.papir.split('x').map(Number); return { w, h }; };
  const viceKusu = () => sada.length > 0 || Math.round(+p.arch.kusu || 1) > 1 || (p.podlozka.ano && p.druh === 'pasek');
  function uloz() { try { localStorage.setItem(KLIC, JSON.stringify({ p, zobraz, tisk })); } catch (e) { /* plné úložiště */ } }
  function ulozSadu() { try { localStorage.setItem(KLIC_SADA, JSON.stringify(sada)); } catch (e) { Dialog.chyba('Sadu se nepodařilo uložit – úložiště prohlížeče je plné.'); } }
  let casovac = 0, beh = 0, chciPrizpusobit = true;
  function prepocet(prizpusobit, bezHistorie) {
    uloz();
    if (prizpusobit) chciPrizpusobit = true;
    if (!bezHistorie) { clearTimeout(hist.casovac); hist.casovac = setTimeout(zaznam, 600); }
    clearTimeout(casovac);
    casovac = setTimeout(async () => {
      const ja = ++beh;
      try { await pripravNapis(); } catch (e) { extra.napis = null; }
      if (ja !== beh) return;
      try {
        arch = viceKusu() ? Z.arch(p, { papir: papir(), okraj: tisk.okraj }, extra, sada) : null;
        model = arch && !sada.length ? arch.kus : Z.sestav(p, extra);   // bez sady je první kus archu právě upravovaný návrh
      } catch (e) {
        model = { druh: p.druh, sirka: 60, vyska: 160, obrys: [], diry: [], cesty: [], otevrene: [], kresba: [], pomocne: [], varovani: [t('Výpočet selhal: {chyba}', { chyba: e.message })], info: { nejuzsi: Infinity, otvoru: 0, delkaRezu: 0 } };
        arch = null;
      }
      if (chciPrizpusobit) { pohled = null; chciPrizpusobit = false; }
      stav(); kresli();
    }, 50);
  }
  const cs = (x, d) => Number(x).toLocaleString('cs-CZ', { maximumFractionDigits: d == null ? 1 : d });
  function stav() {
    const i = model.info, s = [`<span>Rozměr <b>${cs(model.sirka - 2)} × ${cs(model.vyska - 2)} mm</b></span>`];
    s.push(`<span>otvorů <b>${i.otvoru}</b></span>`);
    if (isFinite(i.nejuzsi)) s.push(`<span>nejužší můstek <b class="${i.nejuzsi >= p.mustek * 0.95 ? 'dobre' : 'zle'}">${cs(i.nejuzsi)} mm</b></span>`);
    s.push(`<span>délka řezu <b>${cs(i.delkaRezu / 1000, 2)} m</b></span>`);
    $('stav').innerHTML = s.join('');
    const varovani = model.varovani.concat(arch ? arch.varovani.filter(x => !model.varovani.includes(x)) : []);
    $('hlaseni').innerHTML = varovani.map(x => `<div>⚠️ ${String(x).replace(/[<&]/g, '')}</div>`).join('');
    const ukazany = ukazArch() ? arch : model, pom = ukazArch() ? arch.listy.flatMap(l => l.pomocne) : model.pomocne;
    const maRez = ukazArch() ? arch.listy.some(l => l.otevrene.length) : model.otevrene.length, maKresbu = ukazArch() ? arch.listy.some(l => l.kresba.length) : model.kresba.length;
    const maOhyb = pom.some(x => !x.magnet), maMagnet = pom.some(x => x.magnet);
    $('lgRez').hidden = !maRez; $('lgKresba').hidden = !maKresbu; $('lgOhyb').hidden = !maOhyb; $('lgMagnet').hidden = !maMagnet;
    $('legenda').hidden = !(ukazany && (maRez || maKresbu || maOhyb || maMagnet));
    $('archInfo').hidden = !arch;
    if (arch) $('archInfo').innerHTML = `<span>K tisku <b>${arch.kusu} ks</b></span> · <span>listů <b>${arch.listy.length}</b></span> · <span>řez celkem <b>${cs(arch.info.delkaRezu / 1000, 2)} m</b></span>`;
  }

  const hexRgb = h => window.STENCIL_VYSTUP.hexRgb(h);
  const kontrast = hex => { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? '#111111' : '#f5f5f5'; };
  /* primitiva pro plátno, SVG i PDF; m = model, list archu nebo sloučený výkres */
  function primitiva(m, styl) {
    const o = [], pod = m.podlozky || m.podlozka || [];
    if (styl === 'rez') {
      const rez = m.cesty.concat(pod);
      // společné vrstvy papírových stránek; pořadí = pořadí práce (kreslit, rýhovat, řezat)
      if (m.kresba.length) o.push({ t: 'cary', cesty: m.kresba, barva: '#000000', w: 0.1, otevrene: true, vrstva: 'TISK' });
      for (const x of m.pomocne) if (!x.magnet) o.push({ t: 'cary', cesty: x.cesty, barva: '#0000ff', w: 0.1, otevrene: true, vrstva: 'OHYB_HORA' });
      if (rez.length) o.push({ t: 'cary', cesty: rez, barva: '#ff0000', w: 0.1, vrstva: 'REZ' });
      if (m.otevrene.length) o.push({ t: 'cary', cesty: m.otevrene, barva: '#ff0000', w: 0.1, otevrene: true, vrstva: 'REZ' });
      return o;
    }
    const tiskem = styl === 'tisk', obrysy = tiskem && tisk.obrysy;
    if (pod.length) o.push(obrysy ? { t: 'cary', cesty: pod, barva: '#000000', w: 0.2 } : tiskem ? { t: 'plocha', cesty: pod, vypln: '#eeeeee', cara: '#000000', w: 0.2 } : { t: 'plocha', cesty: pod, vypln: p.barvy[2] });
    if (m.cesty.length) o.push(obrysy ? { t: 'cary', cesty: m.cesty, barva: '#000000', w: 0.2 } : tiskem ? { t: 'plocha', cesty: m.cesty, vypln: '#dcdcdc', cara: '#000000', w: 0.2 } : { t: 'plocha', cesty: m.cesty, vypln: p.barvy[0] });
    if (m.otevrene.length) o.push({ t: 'cary', cesty: m.otevrene, barva: tiskem ? '#000000' : '#d32f2f', w: tiskem ? 0.2 : 0.3, otevrene: true });
    if (m.kresba.length) o.push({ t: 'cary', cesty: m.kresba, barva: tiskem ? '#000000' : '#1f6fd1', w: tiskem ? 0.15 : 0.3, otevrene: true });
    for (const x of m.pomocne) o.push({ t: 'cary', cesty: x.cesty, barva: x.barva, w: x.w, carky: x.carky, otevrene: x.otevrene });
    return o;
  }

  /* ---------- náhled ---------- */
  const cv = $('platno'), ctx = cv.getContext('2d');
  let pohled = null;
  const ukazArch = () => !!(arch && zobraz.arch && arch.listy.length && (sada.length > 0 || Math.round(+p.arch.kusu || 1) > 1));
  const vKnize = () => zobraz.kniha && p.druh === 'pasek' && !ukazArch();
  const MEZI_LISTY = 14;
  function ramec() {   // co má být v náhledu vidět (s knihou je to širší, arch = listy vedle sebe)
    if (ukazArch()) return { x: 0, y: 0, w: arch.listy.length * (arch.papir.w + MEZI_LISTY) - MEZI_LISTY, h: arch.papir.h };
    if (!vKnize()) return { x: 0, y: 0, w: model.sirka, h: model.vyska };
    const kw = Math.max(125, model.sirka + 30);
    return { x: (model.sirka - kw) / 2, y: 0, w: kw, h: model.vyska + 12 };
  }
  function prizpusob() {
    const w = cv.clientWidth, h = cv.clientHeight, r = ramec(), s = Math.min(w / r.w, h / r.h) * 0.92;
    pohled = { s, x: (w - r.w * s) / 2 - r.x * s, y: (h - r.h * s) / 2 - r.y * s };
  }
  function kniha() {   // zavřená kniha zepředu: záložka z ní nahoře vykukuje
    const r = ramec(), nad = Math.min(model.vyska * 0.45, Math.max(18, model.vyska - Math.min(+p.delka || 150, model.vyska) + Math.min(22, p.delka * 0.15)));
    const x = r.x + 4, y = nad, w = r.w - 8, h = r.h - nad - 2;
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(x + 3, y - 3.5, w - 6, 5);   // blok listů
    ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 0.25;
    ctx.beginPath(); for (let i = 0; i < 5; i++) { ctx.moveTo(x + 3, y - 3 + i * 0.8); ctx.lineTo(x + w - 3, y - 3 + i * 0.8); } ctx.stroke();
    ctx.fillStyle = '#7a2e2e'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 2.5); else ctx.rect(x, y, w, h); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + 6, y, 2.2, h);
    ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 0.6; ctx.strokeRect(x + 14, y + 8, w - 22, h - 16);
  }
  function kresli() {
    if (!model) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    if (!pohled) prizpusob();
    const podklad = p.barvy[1];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = podklad; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(pohled.x, pohled.y); ctx.scale(pohled.s, pohled.s);
    if (ukazArch()) {
      arch.listy.forEach((l, i) => {
        const x0 = i * (arch.papir.w + MEZI_LISTY);
        ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x0, 0, arch.papir.w, arch.papir.h);
        ctx.setLineDash([4 / pohled.s, 3 / pohled.s]); ctx.strokeStyle = kontrast(podklad); ctx.lineWidth = 1 / pohled.s;
        ctx.strokeRect(x0, 0, arch.papir.w, arch.papir.h); ctx.setLineDash([]);
        ctx.save(); ctx.translate(x0 + arch.okraj, arch.okraj);
        V.canvas(ctx, primitiva(l, 'nahled'), 1 / pohled.s);
        ctx.restore();
      });
    } else {
      V.canvas(ctx, primitiva(model, 'nahled'), 1 / pohled.s);
      if (vKnize()) kniha();
      const b = model.info && model.info.kde;
      if (zobraz.mustek && !vKnize() && b && isFinite(b.min) && b.min < p.mustek * 1.5) {
        ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(2.5, 9 / pohled.s), 0, Math.PI * 2);
        ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = 2 / pohled.s; ctx.stroke();
      }
    }
    ctx.restore();
    if (zobraz.meritko) {
      const d = 10 * pohled.s, x = 12, y = h - 14;
      ctx.strokeStyle = ctx.fillStyle = kontrast(podklad); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.moveTo(x + d, y - 4); ctx.lineTo(x + d, y + 4); ctx.stroke();
      ctx.font = '12px sans-serif'; ctx.fillText('10 mm', x + d + 6, y + 4);
    }
  }
  new ResizeObserver(() => { pohled = null; kresli(); }).observe(cv);
  const zoom = (f, cx, cy) => {
    if (!pohled) return;
    cx = cx == null ? cv.clientWidth / 2 : cx; cy = cy == null ? cv.clientHeight / 2 : cy;
    const s = Math.max(0.05, Math.min(200, pohled.s * f)), k = s / pohled.s;
    pohled = { s, x: cx - (cx - pohled.x) * k, y: cy - (cy - pohled.y) * k };
    kresli();
  };
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const doteky = new Map();
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (er) { /* syntetická událost */ } doteky.set(e.pointerId, [e.clientX, e.clientY]); });
  cv.addEventListener('pointermove', e => {
    if (!doteky.has(e.pointerId) || !pohled) return;
    const [px, py] = doteky.get(e.pointerId);
    if (doteky.size === 2) {
      const [a, b] = [...doteky.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      doteky.set(e.pointerId, [e.clientX, e.clientY]);
      const [c, d] = [...doteky.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]), r = cv.getBoundingClientRect();
      if (d0 > 0) zoom(d1 / d0, (c[0] + d[0]) / 2 - r.left, (c[1] + d[1]) / 2 - r.top);
      return;
    }
    doteky.set(e.pointerId, [e.clientX, e.clientY]);
    pohled.x += e.clientX - px; pohled.y += e.clientY - py; kresli();
  });
  const pust = e => doteky.delete(e.pointerId);
  cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', pust);
  cv.addEventListener('dblclick', () => { pohled = null; kresli(); });

  /* ---------- export ---------- */
  const NAZVY = { pasek: 'zalozka', roh: 'rohova_zalozka', preklad: 'zalozka_pres_hranu' };
  function stahni(data, jmeno, typ) {
    if (typeof window.__papzalZachyt === 'function') { window.__papzalZachyt(jmeno, data); return; }   // háček pro testy
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: typ }));
    a.download = jmeno; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const jmeno = () => (sada.length ? 'sada_zalozek' : (sbirka && sbirka.aktivni()) || NAZVY[p.druh]).replace(/[^\p{L}\p{N}._-]+/gu, '_');
  let pismoSlib = null;
  function nactiSkript(src) {
    return new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => zle(new Error(src)); document.head.appendChild(s); });
  }
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismoSlib) return pismoSlib;
    pismoSlib = nactiSkript('stitky_panely/fonty/LiberationSans-Regular.ttf.js').then(() => (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null, () => { pismoSlib = null; return null; });
    return pismoSlib;
  }
  /* to, co se opravdu tiskne a řeže: vždy rozložení na listy (i pro jeden kus) */
  async function kTisku() {
    try { await pripravNapis(); } catch (e) { extra.napis = null; }
    return Z.arch(p, { papir: papir(), okraj: tisk.okraj }, extra, sada);
  }
  const POSTUP = {
    pasek: ['Šedá plocha je papír, bílá místa se vyřezávají – nejdřív otvory od středu, obrys až nakonec.', 'Samostatné černé čáry uvnitř (jazýček, třásně) jen nařízněte; tenké čárky u křížení pramenů stačí obtáhnout perem.'],
    roh: ['Vystřihněte obrys a otvory. Obě trojúhelníkové chlopně přehněte na čárkovaných čarách přes čtverec.', 'Chlopně slepte k sobě (ne ke čtverci), vzorovanou navrch. Roh stránky patří do vzniklé kapsy.'],
    preklad: ['Vystřihněte obrys a otvory, přeložte na čárkované čáře.', 'Dovnitř na tečkované kroužky nalepte magnety tak, aby se přitahovaly.'],
  };
  async function pdf() {
    if (!window.jspdf) return Dialog.chyba('Knihovna jsPDF se nenačetla.');
    const A = await kTisku();
    if (!A.listy.length) return Dialog.chyba('Záložka se na zvolený papír nevejde – zvolte větší formát.');
    const pismo = await nactiPismo(), k = A.kus;
    const nazvy = { pasek: 'Vystřihovaná záložka', roh: 'Rohová záložka', preklad: 'Záložka přes hranu listu' };
    const radky = [sada.length ? t('Sada {kusu} záložek', { kusu: A.kusu }) : t('Záložka {sirka} × {vyska} mm', { sirka: cs(k.sirka - 2), vyska: cs(k.vyska - 2) }) + (A.kusu > 1 ? t(', {kusu} ks', { kusu: A.kusu }) : '')];
    if (isFinite(A.info.nejuzsi)) radky.push(t('Nejužší můstek papíru {nejuzsi} mm, otvorů {otvoru}', { nejuzsi: cs(A.info.nejuzsi), otvoru: A.info.otvoru }));
    const postup = (sada.length ? [...new Set(sada.map(x => x.p.druh))] : [p.druh]).flatMap(d => POSTUP[d]).map(x => t(x));
    if (A.listy.some(l => l.podlozky.length)) postup.push(t('Světlejší tvary bez otvorů jsou podložky – vyřízněte je z papíru jiné barvy a podlepte.'));
    if (tisk.zrcadlit) postup.push(t('Tisk je zrcadlový: vytiskněte na rub papíru, vyřízněte a otočte.'));
    const doc = VY.pdf(window.jspdf.jsPDF, A, { nazev: t(sada.length ? 'Vystřihované záložky' : nazvy[p.druh]), radky, postup, pismo, uvod: tisk.uvod, zrcadlit: tisk.zrcadlit, hexRgb, primitiva: l => primitiva(l, 'tisk') });
    stahni(doc.output('blob'), jmeno() + '.pdf');
  }
  async function vykres(styl) {
    const A = await kTisku();
    if (!A.listy.length) { Dialog.chyba('Záložka se na zvolený papír nevejde – zvolte větší formát.'); return null; }
    const S = Z.slouceno(A);
    return { S, prim: primitiva(S, styl) };
  }
  async function png() {
    const x0 = await vykres('nahled'); if (!x0) return;
    const m = x0.S, k = Math.min(300 / 25.4, 12000 / m.sirka, 12000 / m.vyska);
    const c = document.createElement('canvas'); c.width = Math.ceil(m.sirka * k); c.height = Math.ceil(m.vyska * k);
    const x = c.getContext('2d'); x.scale(k, k);
    V.canvas(x, x0.prim, 0);
    c.toBlob(b => (b ? stahni(b, jmeno() + '.png') : Dialog.chyba('Obrázek je moc velký.')), 'image/png');
  }
  async function stl() {
    try {
      if (!window.THREE) await nactiSkript('lib/three.r128.min.js');
      try { await pripravNapis(); } catch (e) { extra.napis = null; }
      const m = Z.sestav(p, extra), T = window.THREE, Vv = c => c.map(b => new T.Vector2(b[0], b[1]));
      const s = Z.stl(m, { tloustka: p.tisk3d.tloustka }, (o, h) => T.ShapeUtils.triangulateShape(Vv(o), h.map(Vv)));
      if (!s) return Dialog.chyba('Záložka je prázdná – není co tisknout.');
      stahni(new Blob([s.data], { type: 'model/stl' }), `${jmeno()}_${String(s.tloustka).replace('.', '_')}mm.stl`);
    } catch (e) { Dialog.chyba('STL se nepodařilo vytvořit.'); }
  }
  async function odkaz() {
    zaznam();
    const d = rozdil(p, Z.vychozi()) || {}, url = location.href.split('#')[0] + '#z=' + doB64(JSON.stringify(d));
    if (url.length > 12000) return Dialog.chyba('Návrh s vlastní siluetou je na odkaz moc velký – uložte ho do Mých záložek a pošlete zálohu.');
    try { await navigator.clipboard.writeText(url); Dialog.info('Odkaz na návrh je ve schránce.'); }
    catch (e) { try { history.replaceState(null, '', url); } catch (e2) { location.hash = url.split('#')[1]; } Dialog.info('Odkaz je v adresním řádku – zkopírujte ho odtud.'); }
  }

  /* ---------- sada ---------- */
  const POPISY = { pasek: 'pásek', roh: 'rohová', preklad: 'přes hranu' };
  function popisNavrhu(x) {
    const vz = (Z.VZORY[x.vzor] || Z.VZORY.zadny).nazev.replace(/^\S+\s/, '').toLowerCase();
    const mot = x.druh === 'pasek' && x.hlava && x.hlava.motiv !== 'zadny' && Z.MOTIVY[x.hlava.motiv] ? Z.MOTIVY[x.hlava.motiv].nazev.replace(/^\S+\s/, '').replace('…', '').toLowerCase() + ', ' : '';
    const np = x.napis && x.napis.ano && x.napis.text ? ` „${x.napis.text}“` : '';
    return `${POPISY[x.druh] || x.druh}: ${mot}${vz}${np}`;
  }
  function vypisSadu() {
    $('sada').innerHTML = sada.map((x, i) => `<li><span data-i18n="ne">${i + 1}. ${x.nazev.replace(/[<&]/g, '')}</span><button class="tl" type="button" data-sada-nacist="${i}" title="Načíst k úpravě" aria-label="Načíst k úpravě">✎</button><button class="tl" type="button" data-sada-ven="${i}" title="Odebrat ze sady" aria-label="Odebrat ze sady">✕</button></li>`).join('');
    $('btnSadaSmazat').disabled = !sada.length; $('sadaPozn').hidden = sada.length > 0;
    $('aKusu').disabled = sada.length > 0;
  }
  async function sadaPridat() {
    if (sada.length >= Z.NEJVIC_KUSU) return Dialog.chyba('Sada je plná.');
    try { await pripravNapis(); } catch (e) { extra.napis = null; }
    sada.push({ nazev: popisNavrhu(p), p: JSON.parse(JSON.stringify(p)), extra: JSON.parse(JSON.stringify(extra)) });
    ulozSadu(); vypisSadu(); prepocet(true, true);
  }
  $('sada').addEventListener('click', e => {
    const ven = e.target.closest('[data-sada-ven]'), nac = e.target.closest('[data-sada-nacist]');
    if (ven) { sada.splice(+ven.dataset.sadaVen, 1); ulozSadu(); vypisSadu(); prepocet(true, true); }
    else if (nac && sada[+nac.dataset.sadaNacist]) { p = Z.dopln(JSON.parse(JSON.stringify(sada[+nac.dataset.sadaNacist].p))); napisKlic = ''; doFormulare(); prepocet(true); }
  });

  /* ---------- příkazy a nabídky ---------- */
  const PRIKAZY = {
    nahodny: () => { zaznam(); p = Z.nahodny(p); doFormulare(); prepocet(true); },
    varianta: () => { p.seed = (Math.round(+p.seed || 1) % 999999) + 1; prepocet(); },
    zpet: () => krokHistorie(hist.zpet, hist.vpred), znovu: () => krokHistorie(hist.vpred, hist.zpet),
    pdf, png, stl, odkaz, sadaPridat,
    sadaSmazat: async () => { if (!sada.length || !(await Dialog.potvrd('Vyprázdnit celou sadu?'))) return; sada = []; ulozSadu(); vypisSadu(); prepocet(true, true); },
    svg: async () => { const x = await vykres('nahled'); if (x) stahni(V.svg(x.S, x.prim, t('Záložka')), jmeno() + '.svg', 'image/svg+xml'); },
    svgRez: async () => { const x = await vykres('rez'); if (x) stahni(V.svg(x.S, x.prim, t('Záložka – řez červeně, ohyb modře, kresba černě')), jmeno() + '_rez.svg', 'image/svg+xml'); },
    dxf: async () => { const x = await vykres('rez'); if (x) stahni(V.dxf({ sirka: x.S.sirka, vyska: x.S.vyska, cesty: x.S.cesty.concat(x.S.podlozky), otevrene: x.S.otevrene, kresba: x.S.kresba, ohyby: x.S.pomocne.filter(q => !q.magnet).flatMap(q => q.cesty) }), jmeno() + '.dxf', 'application/dxf'); },
    nahratObr: () => $('souborObr').click(),
    ukMeritko: () => { zobraz.meritko = !zobraz.meritko; },
    ukMustek: () => { zobraz.mustek = !zobraz.mustek; },
    ukKniha: () => { zobraz.kniha = !zobraz.kniha; chciPrizpusobit = true; },
    ukArch: () => { zobraz.arch = !zobraz.arch; chciPrizpusobit = true; },
    prizpusob: () => { pohled = null; kresli(); },
    pribliz: () => zoom(1.4), oddal: () => zoom(1 / 1.4),
    napoveda: () => $('napoveda').showModal(),
    zavritNapovedu: () => $('napoveda').close(),
  };
  const chybaPrikazu = er => { if (window.console) console.error(er); Dialog.chyba(t('Akce se nepovedla: {chyba}', { chyba: (er && er.message) || er })); };
  const stavPrepinacu = () => {
    for (const [prikaz, k] of [['ukMeritko', 'meritko'], ['ukMustek', 'mustek'], ['ukKniha', 'kniha'], ['ukArch', 'arch']]) document.querySelector(`[data-prikaz="${prikaz}"]`).setAttribute('aria-pressed', String(zobraz[k]));
  };
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const n = $(b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky();
    if (bylo) return;
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
  }));
  document.addEventListener('click', e => {
    const pv = e.target.closest('[data-predvolba]');
    if (pv) { zavriNabidky(); zaznam(); p = Z.pouzijPredvolbu(+pv.dataset.predvolba, p); doFormulare(); prepocet(true); return; }
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) {
      e.stopPropagation();
      const prep = b.classList.contains('prep');
      if (!prep) zavriNabidky();
      try { Promise.resolve(PRIKAZY[b.dataset.prikaz]()).catch(chybaPrikazu); } catch (er) { chybaPrikazu(er); }
      if (prep) { stavPrepinacu(); prepocet(false, true); }
      return;
    }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', zavriNabidky);
  $('druhy').addEventListener('click', e => {
    const b = e.target.closest('[data-druh]'); if (!b || b.dataset.druh === p.druh) return;
    p.druh = b.dataset.druh;
    if (p.druh === 'preklad' && (p.konec === 'ocas' || p.konec === 'sikmy')) p.konec = 'obly';
    doFormulare(); prepocet(true);
  });
  addEventListener('keydown', e => {
    const vPoli = e.target.closest && e.target.closest('input,select,textarea');
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (vPoli && vPoli.matches('input[type=text],textarea')) return;   // v textu nechat zpět prohlížeči
      if (e.code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); PRIKAZY.zpet(); }
      else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) { e.preventDefault(); PRIKAZY.znovu(); }
      return;
    }
    if (vPoli || e.altKey) return;
    if (e.key === 'F1') { e.preventDefault(); PRIKAZY.napoveda(); }
    else if (e.code === 'KeyR') PRIKAZY.nahodny();
    else if (e.code === 'KeyV') PRIKAZY.varianta();
    else if (e.key === 'Escape') zavriNabidky();
  });

  const sbirka = window.Tvary ? Tvary.pripoj({
    klic: 'webapp_papirove_zalozky_tvary', typ: 'papirove_zalozky', nazev: 'Zalozky', kontejner: $('tvary'),
    parametry: () => JSON.parse(JSON.stringify(p)),
    pouzij: x => { zaznam(); p = Z.dopln(x); napisKlic = ''; doFormulare(); prepocet(true); },
    popis: popisNavrhu,
  }) : null;

  window.PAPZAL_UI = { parametry: () => p, model: () => model, arch: () => arch, sada: () => sada, extra: () => extra,
    nastav: x => { p = Z.dopln(x); napisKlic = ''; doFormulare(); prepocet(true); } };
  if (zOdkazuNacteno) { try { history.replaceState(null, '', location.href.split('#')[0]); } catch (e) { /* adresa zůstane */ } }
  doFormulare(); vypisSadu(); stavPrepinacu(); tlacitkaHistorie(); prepocet(true, true);
})();
