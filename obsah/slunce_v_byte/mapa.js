/* Slunce v bytě – výběr okna na mapě: Leaflet se načte až při otevření, domy z OpenStreetMap (Overpass). */
(function () {
  'use strict';
  const S = window.SVIT, $ = s => document.querySelector(s), SERVERY = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'], OKOLI = 170;
  let L = null, mapa = null, vrstva = null, vysledek = null, hotovo = null, stred = null, domy = null, beh = 0;
  const vloz = (tag, o) => new Promise((ok, zle) => { const e = Object.assign(document.createElement(tag), o); e.onload = ok; e.onerror = () => zle(new Error('nenačteno')); document.head.append(e); });
  async function nacti() { if (window.L) return; await Promise.all([vloz('link', { rel: 'stylesheet', href: 'lib/leaflet/leaflet.css' }), vloz('script', { src: 'lib/leaflet/leaflet.js' })]); }
  const stav = t => { $('#mStav').textContent = t; };

  async function otevri(d, kdyz) {
    hotovo = kdyz; const w = $('#mapaOkno'); w.showModal(); $('#mHotovo').disabled = true; $('#mNalezy').textContent = ''; vysledek = null;
    try { await nacti(); } catch (e) { stav('Mapu se nepodařilo načíst.'); return; }
    L = window.L; if (!mapa) { mapa = L.map('mapa', { zoomControl: true, maxZoom: 20 }); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(mapa); vrstva = L.layerGroup().addTo(mapa); mapa.on('click', e => klepnuti(e.latlng.lat, e.latlng.lng)); }
    vrstva.clearLayers(); domy = null; stred = null; mapa.setView([d.lat, d.lon], d.domy.length ? 18 : 14); setTimeout(() => mapa.invalidateSize(), 60); stav('Přibližte se ke svému domu a klepněte na stěnu, ve které je okno.');
  }
  async function klepnuti(lat, lon) {
    if (mapa.getZoom() < 16) { mapa.setView([lat, lon], 18); stav('Teď klepněte přesně na stěnu, ve které je okno.'); return; }
    const muj = ++beh; $('#mHotovo').disabled = true; if (!stred || Math.hypot(...S.naMetry(stred[0], stred[1], lat, lon)) > 40) {
      stav('Stahuji okolní domy…'); const q = `[out:json][timeout:20];(way["building"](around:${OKOLI},${lat.toFixed(6)},${lon.toFixed(6)});relation["building"](around:${OKOLI},${lat.toFixed(6)},${lon.toFixed(6)}););out geom;`; let j = null;
      for (const u of SERVERY) { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 25000), r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: c.signal }); if (r.ok) j = await r.json(); clearTimeout(t); } catch (e) { /* zkusí se druhý server */ } if (j) break; }
      if (muj !== beh) return; if (!j || !Array.isArray(j.elements)) { stav('Domy se teď nepodařilo stáhnout. Zkuste to za chvíli, nebo dům naproti zadejte ručně.'); return; } domy = S.zOSM(j.elements, lat, lon); stred = [lat, lon];
    }
    vyber(S.naMetry(stred[0], stred[1], lat, lon));
  }
  const naLL = b => [stred[0] + b[1] / 111195, stred[1] + b[0] / (111320 * Math.cos(stred[0] * Math.PI / 180))];
  function vyber(b) {
    const f = S.fasada(domy, b); vrstva.clearLayers(); domy.forEach((q, i) => L.polygon([q.p, ...(q.diry || [])].map(r => r.map(naLL)), { color: f && i === f.i ? '#c96a00' : '#3b5b8c', weight: f && i === f.i ? 3 : 1.2, fillOpacity: f && i === f.i ? .28 : .14, interactive: false }).addTo(vrstva));
    if (!f || f.v > 25) { stav('Tady žádný dům v mapě není. Klepněte na stěnu některého z vyznačených domů.'); return; }
    const a = f.az * Math.PI / 180, k = l => [f.bod[0] + Math.sin(a) * l, f.bod[1] + Math.cos(a) * l], bok = (l, s) => { const p = k(l); return [p[0] + Math.cos(a) * s, p[1] - Math.sin(a) * s]; }; L.polyline([naLL(k(0)), naLL(k(15))], { color: '#e0480b', weight: 4 }).addTo(vrstva); L.polygon([naLL(k(20)), naLL(bok(13.5, 3)), naLL(bok(13.5, -3))], { color: '#e0480b', fillColor: '#e0480b', fillOpacity: 1, weight: 1 }).addTo(vrstva); L.circleMarker(naLL(f.bod), { radius: 6, color: '#fff', weight: 2, fillColor: '#e0480b', fillOpacity: 1 }).addTo(vrstva);
    const [E, N] = f.bod, pos = r => r.map(q => [Math.round((q[0] - E) * 100) / 100, Math.round((q[1] - N) * 100) / 100]), ll = naLL(f.bod); vysledek = { lat: ll[0], lon: ll[1], az: Math.round(f.az * 10) / 10, domy: domy.map((q, i) => Object.assign({ p: pos(q.p), v: q.v, odhad: q.odhad }, q.diry && q.diry.length ? { diry: q.diry.map(pos) } : {}, i === f.i ? { vlastni: true } : {})) };
    $('#mHotovo').disabled = false; const bezV = domy.filter(q => q.odhad === 2).length; stav(`Okno míří na ${S.svetova(f.az)}. Načteno domů: ${domy.length}, z toho bez údaje o výšce: ${bezV}.`);
  }
  $('#mHotovo').addEventListener('click', () => { if (!vysledek) return; const p = Math.max(0, Math.min(60, +$('#mPatro').value || 0)); $('#mapaOkno').close(); hotovo(Object.assign({ patro: Math.round((p * 3 + .5) * 10) / 10 }, vysledek)); });
  $('#mZavrit').addEventListener('click', () => $('#mapaOkno').close());
  $('#hledej').addEventListener('submit', async ev => {
    ev.preventDefault(); const t = $('#hledejCo').value.trim(), n = $('#mNalezy'); if (!t || !mapa) return; n.textContent = ''; stav('Hledám…');
    try { const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=' + (document.documentElement.lang || 'cs') + '&q=' + encodeURIComponent(t)); if (!r.ok) throw 0; const j = await r.json(); if (!j.length) { stav('Tohle místo mapa nezná. Zkuste jiný zápis adresy.'); return; } stav('Vyberte místo ze seznamu.'); for (const q of j) { const b = document.createElement('button'); b.type = 'button'; b.dataset.i18n = 'ne'; b.textContent = q.display_name; b.onclick = () => { n.textContent = ''; mapa.setView([+q.lat, +q.lon], 18); stav('Teď klepněte přesně na stěnu, ve které je okno.'); }; n.append(b); } if (j.length === 1) n.firstChild.click(); } catch (e) { stav('Hledání teď neodpovídá. Dům najdete i posouváním mapy.'); }
  });
  window.SVIT_MAPA = { otevri, _: { klepnuti, stav: () => ({ domy, vysledek, stred }), mapa: () => mapa } };
})();
