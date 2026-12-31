/* Hodinový stroj – rozbor nepřesné výroby na pozadí. Zpráva {p, tol, od, n, serizeni, id} → výsledky kusů od … od + n − 1. */
/* global importScripts, HSTROJ, HSTROJ_R */
self.window = self; importScripts('geometrie.js', 'jadro.js', 'rozbor.js');
let klic = '', M = null;
self.onmessage = e => { const q = e.data; try { const k = JSON.stringify(q.p); if (k !== klic) { M = HSTROJ.postav(q.p); klic = k; } M.serizeni = q.serizeni; self.postMessage({ id: q.id, v: HSTROJ_R.serie(M, q.tol, q.od, q.n) }); } catch (err) { self.postMessage({ id: q.id, chyba: String(err && err.message || err) }); } };
