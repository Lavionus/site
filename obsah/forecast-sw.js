/*
 * Service worker pro Předpověď počasí.
 *
 * Strategie (pečlivě zvolená, aby se NIKDY nedržela stará verze stránky):
 *  - HTML a soubory z vlastní domény: NETWORK-FIRST → vždy se zkusí stáhnout
 *    čerstvá verze, cache slouží jen jako offline záloha.
 *  - CDN knihovny (cdnjs – Chart.js, Leaflet): CACHE-FIRST → URL jsou verzované,
 *    obsah se nemění, offline pak grafy fungují.
 *  - API data (Open-Meteo, RainViewer) a mapové dlaždice: SW je vůbec neobsluhuje.
 *    O offline předpověď se stará localStorage cache přímo v aplikaci.
 *
 * Při vydání nové verze zvyšte VERSION – stará cache se při aktivaci smaže.
 */
const VERSION = 'v46';
const PREFIX = 'forecast-cache-';
const CACHE_NAME = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll([
        './forecast.html', './forecast.webmanifest', './forecast-orp.json', './forecast-icon-192.png', './forecast-icon-512.png', './forecast-ikony.js', './forecast-vitr.js',
        '../common.css', '../theme.js', '../podpis.js',
        '../i18n.js', '../i18n/jazyky.js', '../i18n/en/_seznam.js', '../i18n/en/_spolecne.js', '../i18n/en/forecast.js',
        './lib/chart.min.js', './lib/hammer.min.js', './lib/chartjs-plugin-zoom.min.js',
        './lib/leaflet/leaflet.css', './lib/leaflet/leaflet.js',
        './lib/maplibre/maplibre-gl.css', './lib/maplibre/maplibre-gl.js',
        './lib/maplibre/leaflet-maplibre-gl.js', './lib/maplibre/ofm-basemap.js',
      ]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Mazat jen VLASTNÍ staré cache. Na stejném originu běží i service worker
      // rozcestníku (webapp-*); bez filtru na prefix by si weby navzájem mazaly
      // offline cache při každé aktualizaci verze.
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Data a mapové dlaždice nikdy neukládej ani neobsluhuj
  if (/(^|\.)(open-meteo\.com|rainviewer\.com|openstreetmap\.org|opentopomap\.org|cartocdn\.com)$/.test(url.hostname)) {
    return;
  }

  // Vlastní doména (HTML, ikony, manifest): network-first
  if (req.mode === 'navigate' || url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return resp;
        })
        // Offline: u navigace ignoruj query string (?kiosk=1 apod.), ať se najde uložená stránka
        .catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }))
    );
    return;
  }

  // CDN knihovny: cache-first
  if (/(^|\.)cdnjs\.cloudflare\.com$/.test(url.hostname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit ||
        fetch(req).then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return resp;
        })
      )
    );
  }
  // Vše ostatní projde bez zásahu service workeru
});
