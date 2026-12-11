/* ============================================================
   papirove_zalozky/predvolby.js – hotové kombinace (nabídka ⭐ Předvolby).
   Předvolba přepíše jen to, co uvádí; zbytek se bere z výchozích hodnot.
   `vz` = parametry právě zvoleného vzoru.
   ============================================================ */
(function (koren) {
  'use strict';
  function registruj(Z) {
    Z.PREDVOLBY = [
      { nazev: '🐉 Dračí stráž', p: { druh: 'pasek', sirka: 45, delka: 150, konec: 'ocas', hlava: { motiv: 'drak', velikost: 62 }, vzor: 'mrizka', vz: { tvar: 'supiny', velikost: 9, plnost: 0.4 } } },
      { nazev: '🐲 Dračí hlava s copem', p: { druh: 'pasek', sirka: 40, delka: 140, konec: 'spicka', hlava: { motiv: 'dracihlava', velikost: 60 }, vzor: 'uzel', vz: { sloupcu: 3, zlomy: 0, pramen: 0.5 } } },
      { nazev: '🦇 Drak v letu', p: { druh: 'pasek', sirka: 38, delka: 150, konec: 'ocas', hlava: { motiv: 'drak2', velikost: 60 }, vzor: 'bunky', vz: { velikost: 9, soumerne: true, oble: 0.6 } } },
      { nazev: '🐉 Čínský drak', p: { druh: 'pasek', sirka: 42, delka: 150, konec: 'obly', hlava: { motiv: 'drakcinsky', velikost: 58 }, vzor: 'vlny', vz: { rozestup: 7, vyska: 0.9, faze: 0.5 } } },
      { nazev: '🐣 Dráče', p: { druh: 'pasek', sirka: 40, delka: 130, konec: 'ocas', hlava: { motiv: 'drakmlade', velikost: 46 }, vzor: 'rozsyp', vz: { tvar: 'kruhy', hustota: 0.6, min: 3, max: 9 } } },
      { nazev: '🦅 Gryf s uzlem', p: { druh: 'pasek', sirka: 44, delka: 150, konec: 'spicka', hlava: { motiv: 'gryf', velikost: 58 }, vzor: 'uzel', vz: { sloupcu: 3, zlomy: 0.2, soumernost: 'obe' } } },
      { nazev: '🦄 Jednorožec', p: { druh: 'pasek', sirka: 40, delka: 150, konec: 'praporek', hlava: { motiv: 'jednorozec', velikost: 52 }, vzor: 'rozsyp', vz: { tvar: 'hvezdy', hustota: 0.7, min: 4, max: 10 } } },
      { nazev: '🦊 Liška ve větvích', p: { druh: 'pasek', sirka: 42, delka: 150, konec: 'obly', hlava: { motiv: 'liska', velikost: 50 }, vzor: 'vetvicka', vz: { vlny: 3, listu: 6 } } },
      { nazev: '🐺 Vlk a noc', p: { druh: 'pasek', sirka: 40, delka: 150, konec: 'spicka', hlava: { motiv: 'vlk', velikost: 54 }, vzor: 'rozsyp', vz: { tvar: 'nebe', hustota: 0.7 } } },
      { nazev: '🪢 Keltský uzel', p: { druh: 'pasek', sirka: 42, delka: 170, vrch: 'oblouk', konec: 'spicka', hlava: { motiv: 'zadny' }, vzor: 'uzel', vz: { sloupcu: 3, zlomy: 0.2, soumernost: 'obe' } } },
      { nazev: '🪡 Krajková', p: { druh: 'pasek', sirka: 48, delka: 170, vrch: 'obly', konec: 'obloucky', okraj: 'oblouky', okrajHloubka: 2.5, okrajRoztec: 8, hlava: { motiv: 'zadny' }, vzor: 'krajka', vz: { motiv: 'kapka', motiv2: 'krouzek', sloupcu: 2 }, otvor: { ano: true, kde: 'nahore', prumer: 4 } } },
      { nazev: '🧶 Motanice', p: { druh: 'pasek', sirka: 42, delka: 165, vrch: 'rovny', rohy: 6, konec: 'rovny', hlava: { motiv: 'zadny' }, vzor: 'motanice', vz: { niti: 2, smycky: 9 } } },
      { nazev: '🦉 Soví les', p: { druh: 'pasek', sirka: 42, delka: 150, konec: 'obly', hlava: { motiv: 'sova', velikost: 50 }, vzor: 'vetvicka', vz: { vlny: 3, listu: 6 } } },
      { nazev: '🐈 Kočka a hvězdy', p: { druh: 'pasek', sirka: 40, delka: 150, konec: 'obly', hlava: { motiv: 'kocka', velikost: 52 }, vzor: 'rozsyp', vz: { tvar: 'nebe', hustota: 0.7 } } },
      { nazev: '🏰 Hrad', p: { druh: 'pasek', sirka: 50, delka: 150, konec: 'zoubky', hlava: { motiv: 'hrad', velikost: 50 }, vzor: 'mrizka', vz: { tvar: 'okna', velikost: 12 } } },
      { nazev: '🗡️ Meč', p: { druh: 'pasek', sirka: 24, delka: 170, ram: 2.5, konec: 'spicka', hlava: { motiv: 'mec', velikost: 62 }, vzor: 'zadny' } },
      { nazev: '🌀 Spirály', p: { druh: 'pasek', sirka: 40, delka: 165, vrch: 'obly', konec: 'obly', hlava: { motiv: 'zadny' }, vzor: 'spiraly', vz: { zavity: 2, stridat: true } } },
      { nazev: '🦋 Vážčí křídlo', p: { druh: 'pasek', sirka: 44, delka: 160, konec: 'obly', hlava: { motiv: 'motyl', velikost: 44 }, vzor: 'bunky', vz: { velikost: 10, soumerne: true, oble: 0.7 } } },
      { nazev: '☀️ Art deco', p: { druh: 'pasek', sirka: 46, delka: 165, vrch: 'visacka', konec: 'praporek', hlava: { motiv: 'zadny' }, vzor: 'paprsky', vz: { paprsku: 16, kruhy: 16, stred: 'nahore' }, otvor: { ano: true, kde: 'nahore', prumer: 4 } } },
      { nazev: '🌊 Vlny', p: { druh: 'pasek', sirka: 44, delka: 160, konec: 'obly', hlava: { motiv: 'lod', velikost: 46 }, vzor: 'vlny', vz: { rozestup: 8, vyska: 0.8, faze: 0.5 } } },
      { nazev: '📎 Sponka se srdcem', p: { druh: 'pasek', sirka: 34, delka: 90, konec: 'obly', hlava: { motiv: 'srdce', velikost: 34 }, vzor: 'rozsyp', vz: { tvar: 'srdce', hustota: 0.5, min: 4, max: 8 }, jazycek: { ano: true, sirka: 14, delka: 30 } } },
      { nazev: '📐 Rohová krajka', p: { druh: 'roh', roh: { strana: 70, hrana: 'oblouky', hloubka: 4, pocet: 5 }, vzor: 'krajka', vz: { motiv: 'kapka', motiv2: 'krouzek', sloupcu: 3 } } },
      { nazev: '📐 Rohová šupinatá', p: { druh: 'roh', roh: { strana: 70, hrana: 'spicky', hloubka: 5, pocet: 6 }, vzor: 'mrizka', vz: { tvar: 'supiny', velikost: 10, plnost: 0.45 } } },
      { nazev: '🧲 Magnetická s buňkami', p: { druh: 'preklad', sirka: 30, konec: 'obly', preklad: { delka: 60, magnet: 10, obe: false }, vzor: 'bunky', vz: { velikost: 8 } } },
    ];
    /* použije předvolbu na výchozí hodnoty; barvy a arch se berou ze stávajícího nastavení */
    Z.pouzijPredvolbu = function (i, stavajici) {
      const pv = Z.PREDVOLBY[i], v = Z.vychozi();
      if (!pv) return stavajici || v;
      v.hlava.motiv = 'zadny';
      for (const k of Object.keys(pv.p)) {
        if (k === 'vz') continue;
        if (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k])) Object.assign(v[k], pv.p[k]); else v[k] = pv.p[k];
      }
      v.vzory[v.vzor] = Object.assign(Z.vychoziVzoru(v.vzor), pv.p.vz || {});
      if (stavajici) {   // předvolba mění tvar a vzor; barvy, tisk, nápis, podložka a nahraná silueta zůstávají
        v.barvy = stavajici.barvy.slice(); v.arch = Object.assign({}, stavajici.arch); v.mustek = stavajici.mustek; v.seed = stavajici.seed;
        v.napis = Object.assign({}, stavajici.napis); v.podlozka = Object.assign({}, stavajici.podlozka); v.tisk3d = Object.assign({}, stavajici.tisk3d);
        v.hlava.vlastni = stavajici.hlava.vlastni;
      }
      return v;
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = registruj;
  else registruj(koren.PAPZAL);
})(typeof window !== 'undefined' ? window : globalThis);
