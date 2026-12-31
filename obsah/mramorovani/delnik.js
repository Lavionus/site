/* mramorovani/delnik.js – worker: počítá pásy obrazu (scéna se skládá jednou a drží se v paměti) a pokřivuje snímky při tažení */
'use strict';
importScripts('jadro.js', 'maska.js', 'suseni.js', 'pokriveni.js');
const sceny = new Map(), snimky = new Map(); let tah = null;
const uloz = (m, k, v, nej) => { m.set(k, v); while (m.size > nej) m.delete(m.keys().next().value); };
onmessage = e => {
  const z = e.data;
  if (z.typ === 'scena') return uloz(sceny, z.id, MRAMOR.sestav(z.projekt, z.doKroku), 6);
  if (z.typ === 'snimek') return uloz(snimky, z.id, z.z, 3);
  try {
    const t = performance.now(); let ven;
    if (z.typ === 'pas') { const sc = sceny.get(z.scena); if (!sc) { postMessage({ id: z.id, chyba: 'chybí scéna' }); return; } ven = new Uint8ClampedArray(z.o.w * z.o.h * 4); MRAMOR_SUSENI.vykresli(sc, z.o, ven); }
    else { const s = snimky.get(z.snimek); if (!s) { postMessage({ id: z.id, chyba: 'chybí snímek' }); return; } if (!tah || tah.id !== z.tah) tah = { id: z.tah, ops: MRAMOR.sestav(z.projekt).ops }; ven = new Uint8ClampedArray(s.w * z.vyska * 4); MRAMOR_POKRIV.pouzij(s, tah.ops, z.od, z.vyska, ven); }
    postMessage({ id: z.id, data: ven, ms: performance.now() - t }, [ven.buffer]);
  } catch (chyba) { postMessage({ id: z.id, chyba: String(chyba && chyba.message || chyba) }); }
};
