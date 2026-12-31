/* Výpočty ve vlastním vlákně. Zpráva: { id, hra, co, stav, uroven, hrac… } → { id, vysledek } nebo { id, chyba }; dlouhé výpočty posílají i { id, prubeh }.
   Kostky sem chodí až hozené (jako součást stavu), soupeř budoucí hody nezná. Zrušit výpočet = ukončit worker. */
importScripts('sit.js', 'sit_hyper.js', 'zaver.js', 'vrhcaby.js', 'mlyn.js', 'tafl.js', 'jadro.js', 'ulohy.js', 'rozbor.js');
const M = self.STARE_MLYN, V = self.STARE_VRHCABY, T = self.STARE_TAFL, U = self.STARE_ULOHY, J = self.STARE_JADRO;
self.onmessage = e => {
  const { id, hra, co, stav, uroven, hrac } = e.data; let v, posl = 0;
  const prubeh = p => { if (Date.now() - posl > 90) { posl = Date.now(); self.postMessage({ id, prubeh: p }); } };
  try {
    if (co === 'rozbor') { const r = self.STARE_ROZBOR.rozbor(e.data.partie, {}); for (;;) { const k = r.next(); if (k.done) { v = k.value; break; } prubeh(k.value); } }
    else if (co === 'uloha') v = U.zkontroluj(hra, stav, e.data.tah, e.data.n, e.data.cil);
    else if (co === 'reseni') v = U.reseni(hra, stav, e.data.n, e.data.cil);
    else if (co === 'vrh') v = e.data.p ? U.zkontrolujVrh(e.data.typ, stav, e.data.p) : { R: (e.data.typ === 'kryti' ? U.kryti : U.koncovka)(stav).slice(0, 6) };
    else if (co === 'simulace') {                 // obě možnosti se hrají se stejným semínkem, krychle hned na začátku je daná
      const S = ['nd', 'dt'].map(c => V.simulace(stav, { co: c, nahoda: J.nahoda(20261230) })); let a, b;
      for (let n = 0; n < 1296; n += 18) { a = S[0].krok(18); b = S[1].krok(18); prubeh({ hotovo: n + 18, celkem: 1296, nd: a, dt: b }); } v = { nd: a, dt: b };
    } else if (co === 'krychle') v = V.rozborKrychle(Object.assign({}, stav, { faze: 'hod' }));
    else if (hra === 'vrhcaby') {
      const u = uroven === 0 ? V.stupne()[e.data.stupen - 1] : uroven;
      if (co === 'tah') v = V.vyberTah(stav, u);
      else if (co === 'dvoj') v = V.chceZdvojit(stav, u);
      else if (co === 'prijmi') v = V.prijmeZdvojeni(stav, u);
      else if (co === 'vzdani') v = V.cenaVzdani(stav, hrac);
      else if (co === 'sance') { const h = stav.naTahu, o = V.odhadPresny(stav.p, h); v = h === hrac ? o : { v: 1 - o.v, g: o.m, m: o.g }; }
    } else {
      const G = hra === 'mlyn' ? M : T;
      if (co === 'tah') v = uroven === 0 ? G.souper(stav, 0, G.stupne(stav.volby)[e.data.stupen - 1]) : G.souper(stav, uroven);
      else if (co === 'remiza') { const r = G.souper(stav, 3, { cas: 500 }); const h = stav.naTahu === hrac ? r.hodnota : -r.hodnota; v = h <= 25; }   // hrac = počítač: přijme, když sám nestojí líp
    }
    self.postMessage({ id, vysledek: v });
  } catch (chyba) { self.postMessage({ id, chyba: String(chyba && chyba.stack || chyba) }); }
};
