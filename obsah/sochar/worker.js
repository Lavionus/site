/* ============================================================
   sochar/worker.js – těžké operace se sítí mimo hlavní vlákno (remesh, dělení, zjednodušení, přesíťování).
   Zpráva: {op, data: {poz, tri, barva, maska}, param} → průběžně {prubeh: 0..1}, nakonec {hotovo: data} nebo {chyba}.
   ============================================================ */
'use strict';
importScripts('jadro/sit.js', 'jadro/bvh.js', 'jadro/historie.js', 'jadro/zrcadlo.js', 'jadro/stetce.js',
  'jadro/maska.js', 'jadro/alfy.js', 'jadro/topologie.js', 'jadro/remesh.js', 'jadro/sdf.js', 'jadro/generator.js', 'jadro/gen_doplnky.js', 'jadro/tisk.js', 'jadro/podstavec.js');

function obnov(d) {
  const s = SCH.Sit.zPoli(d.poz, d.tri);
  s.barva.set(d.barva); s.maska.set(d.maska);
  return s;
}
function zabal(s) {
  return { poz: s.poz.slice(0, s.nV * 3), tri: s.tri.slice(0, s.nT * 3), barva: s.barva.slice(0, s.nV * 3), maska: s.maska.slice(0, s.nV) };
}

onmessage = e => {
  const { id, op, data, param } = e.data;
  const postMessage = (m, t) => self.postMessage(Object.assign({ id }, m), t);    // každá odpověď nese číslo úlohy
  try {
    const prubeh = x => postMessage({ prubeh: x });
    let r;
    if (op === 'generuj' || op === 'podstavec') {
      r = op === 'generuj' ? SCH.generator.generuj(param.druh, param.p, param.semeno, param.hustota, prubeh) : SCH.podstavec.vyrob(param.p, param.h, prubeh);
      const z = zabal(r);
      postMessage({ hotovo: z }, [z.poz.buffer, z.tri.buffer, z.barva.buffer, z.maska.buffer]);
      return;
    }
    const s = obnov(data);
    if (op === 'remesh') r = SCH.remesh.remesh(s, param.h, prubeh);
    else if (op === 'deleni') r = SCH.remesh.deleni(s, param.hladce);
    else if (op === 'zjednodus') r = SCH.remesh.zjednodus(s, param.cil, prubeh);
    else if (op === 'zjemniVse') r = SCH.topologie.zjemniVse(s, param.L, 4, prubeh);
    else if (op === 'duta') r = SCH.tisk.duta(s, param.t, param.d, param.h, prubeh);
    else throw new Error('neznámá operace ' + op);
    const z = zabal(r);
    if (r.dutiny !== undefined) z.info = { dutiny: r.dutiny, otvoru: r.otvoru };      // dutá socha: kolik dutin a otvorů
    postMessage({ hotovo: z }, [z.poz.buffer, z.tri.buffer, z.barva.buffer, z.maska.buffer]);
  } catch (err) {
    postMessage({ chyba: String(err && err.message || err) });
  }
};
