/* ============================================================
   stopy_zvirat/mapa.js – nálezy z deníku na mapě (Leaflet z obsah/lib)
   Body se kreslí jen v prohlížeči. Mapový podklad se začne stahovat až po výslovném klepnutí (server podkladu z dotazů
   pozná prohlíženou oblast), poloha zařízení se zjistí také jen po klepnutí a neukládá se.
   ============================================================ */
(function () {
  'use strict';
  const { S, $, esc, PRIKAZY, najdi, tr } = window.STOPY, J = window.STOPY_JADRO, D = window.STOPY_DRUHY;
  const POD = { url: 'https://{s}.tile.openstreetmap.de/{z}/{x}/{y}.png', o: { maxZoom: 18, subdomains: 'abc', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, dlaždice openstreetmap.de' } };
  let mapa = null, vrstva = null, podklad = null, ja = null, cekaBod = false, videno = '', vybiram = false;
  const nacti = (typ, src) => new Promise((ok, ne) => { const e = document.createElement(typ); if (typ === 'link') { e.rel = 'stylesheet'; e.href = src; } else e.src = src; e.onload = ok; e.onerror = () => ne(new Error(src)); document.head.appendChild(e); });
  const sPolohou = z => typeof z.lat === 'number' && typeof z.lon === 'number';
  let zaklada = null; const zaloz = () => zaklada || (zaklada = zalozit().catch(e => { zaklada = null; throw e; }));
  async function zalozit() {
    if (!window.L) await Promise.all([nacti('link', 'lib/leaflet/leaflet.css'), nacti('script', 'lib/leaflet/leaflet.js')]);
    const L = window.L; mapa = L.map('dMapaPlocha', { zoomControl: false, attributionControl: true }).setView([49.8, 15.5], 7); mapa.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle: tr('Přiblížit'), zoomOutTitle: tr('Oddálit') }).addTo(mapa); L.control.scale({ imperial: false }).addTo(mapa); vrstva = L.layerGroup().addTo(mapa);
    mapa.on('popupopen', e => { const b = e.popup.getElement().querySelector('.leaflet-popup-close-button'); if (b) b.setAttribute('aria-label', tr('Zavřít')); });
    mapa.on('click', e => { if (!cekaBod) return; cekej(false); window.STOPY.novyNalez({ lat: Math.round(e.latlng.lat * 1e5) / 1e5, lon: Math.round(e.latlng.lng * 1e5) / 1e5 }); });
  }
  function cekej(a) { cekaBod = a; $('dMapaPlocha').classList.toggle('ceka', a); const b = document.querySelector('[data-prikaz=bodMapa]'); b.setAttribute('aria-pressed', String(a)); $('dMapaTip').textContent = !a ? '' : podklad ? 'Klepněte do mapy na místo nálezu.' : 'Klepněte do mapy na místo nálezu. Nejdřív si zapněte podklad, jinak není vidět, kde jste.'; }
  function kresli() {
    if (S.denikMapa !== true) return; const L = window.L, Z = window.STOPY.denik().filter(sPolohou), f = $('dMapaDruh'), druhy = [...new Set(Z.map(z => z.druh || ''))], bylo = f.value;
    f.innerHTML = `<option value="*">všechny druhy</option>` + druhy.map(id => `<option value="${id}">${esc(id ? najdi(id).nazev : 'neurčeno')}</option>`).join(''); f.value = druhy.includes(bylo) ? bylo : '*';
    const V = Z.filter(z => f.value === '*' || (z.druh || '') === f.value); vrstva.clearLayers();
    for (const z of V) {
      const d = najdi(z.druh), e = d ? D.SKUPINY.find(s => s[0] === d.skupina)[2] : '🐾', m = L.marker([z.lat, z.lon], { icon: L.divIcon({ className: 'zn-mapa', html: `<span>${e}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] }), title: tr(J.nazev(z)), alt: tr(J.nazev(z)), keyboard: true });
      m.bindPopup(`<b>${esc(J.nazev(z))}</b><br><span data-i18n="ne">${esc((z.kdy || '').slice(0, 10).split('-').reverse().map(Number).join('. '))}</span>${z.delka ? `<br><span>${J.cislo(z.delka)}${z.sirka ? ' × ' + J.cislo(z.sirka) : ''} cm</span>` : ''}${z.misto ? `<br><span data-i18n="ne">${esc(z.misto)}</span>` : ''}${J.chraneny(z) ? '<br><em>Chráněný druh: místo nikomu neukazujte.</em>' : ''}<br><button class="tl" data-uprav="${z.id}">Upravit</button>`); vrstva.addLayer(m);
    }
    // bez jediného nálezu s polohou se místo prázdné plochy ukáže, co s mapou dělat
    const prazdna = !Z.length && !vybiram; $('dMapaPrazdno').hidden = !prazdna; for (const id of ['dMapaPlocha', 'dMapaListy', 'dMapaPodklad']) $(id).hidden = prazdna || id === 'dMapaPodklad' && !!podklad; if (!prazdna) mapa.invalidateSize();
    const klic = V.map(z => z.id + z.lat + z.lon).join(); if (V.length && klic !== videno) { videno = klic; mapa.fitBounds(L.latLngBounds(V.map(z => [z.lat, z.lon])).pad(0.2), { maxZoom: 15, animate: false }); }
  }
  async function rezim(a) {
    S.denikMapa = a; for (const b of document.querySelectorAll('[data-denik]')) b.setAttribute('aria-pressed', String((b.dataset.denik === 'mapa') === a)); $('dSeznam').hidden = a; $('dMapa').hidden = !a; if (!a) { vybiram = false; if (cekaBod) cekej(false); return; }
    try { await zaloz(); } catch (e) { Dialog.chyba('Mapu se nepodařilo načíst.'); return rezim(false); }
    if (!S.denikMapa) return; mapa.invalidateSize(); kresli();
  }
  Object.assign(PRIKAZY, {
    podkladMapy: b => { if (podklad) return; podklad = window.L.tileLayer(POD.url, POD.o).addTo(mapa); podklad.on('tileerror', () => { $('dMapaTip').textContent = 'Podklad mapy se nenačetl. Body jsou vidět i bez něj.'; }); $('dMapaPodklad').hidden = true; if (cekaBod) cekej(true); },
    bodMapa: () => cekej(!cekaBod), prvniBod: () => { vybiram = true; kresli(); cekej(true); },
    kdeJsem: b => { if (!navigator.geolocation) return Dialog.chyba('Zařízení polohu neposkytuje.'); b.disabled = true; navigator.geolocation.getCurrentPosition(p => { b.disabled = false; const q = [p.coords.latitude, p.coords.longitude]; if (ja) ja.remove(); ja = window.L.circleMarker(q, { radius: 8, color: '#fff', weight: 2, fillColor: '#2f7ff0', fillOpacity: 1 }).addTo(mapa); mapa.setView(q, Math.max(14, mapa.getZoom())); }, () => { b.disabled = false; Dialog.chyba('Polohu se nepodařilo zjistit. Povolte ji v prohlížeči.'); }, { enableHighAccuracy: true, timeout: 20000 }); },
  });
  document.addEventListener('click', e => { const b = e.target.closest('[data-denik]'); if (b) rezim(b.dataset.denik === 'mapa'); });
  $('dMapaDruh').addEventListener('change', () => { videno = ''; kresli(); });
  window.STOPY.poDeniku = () => { if (S.denikMapa && mapa) { mapa.invalidateSize(); kresli(); } }; window.STOPY.mapa = { get podklad() { return !!podklad; }, get mapa() { return mapa; }, rezim };
})();
