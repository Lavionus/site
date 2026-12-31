/* ============================================================
   vyuctovani_najmu/data.js – čísla, která stárnou, na jednom místě.
   Každý údaj má předpis nebo zdroj a den, kdy byl naposledy přečtený.
   Kontrolovat: 1. 1. a 1. 7. repo sazbu, v lednu inflaci, jednou za rok zbytek.
   ============================================================ */
(function (koren) {
  'use strict';
  const DATA = {
    OVERENO: '2026-12-31',

    /* dvoutýdenní repo sazba ČNB vždy k 1. dni pololetí v % (cnb.cz; poslední změna 6. 11. 2026, 17. 12. 2026 ponechána) */
    REPO: { '2020-01-01': 2, '2020-07-01': 0.25, '2021-01-01': 0.25, '2021-07-01': 0.5, '2022-01-01': 3.75, '2022-07-01': 7, '2023-01-01': 7, '2023-07-01': 7,
      '2024-01-01': 6.75, '2024-07-01': 4.75, '2025-01-01': 4, '2025-07-01': 3.5, '2026-01-01': 3.5, '2026-07-01': 3.75, '2027-01-01': 4 },
    PRIRAZKA_PRODLENI: 8,          // procentních bodů nad repo – § 2 odst. 1 nař. vlády 351/2013 Sb.

    /* průměrná roční míra inflace v % (ČSÚ, výpis CSU-000500/2026 z 13. 1. 2026); za rok 2026 vyjde v lednu 2027 */
    INFLACE: { 2018: 2.1, 2019: 2.8, 2020: 3.2, 2021: 3.8, 2022: 15.1, 2023: 10.7, 2024: 2.4, 2025: 2.5 },

    POKUTA_MAX: 50,                // Kč za den – § 13 odst. 2 zákona 67/2013 Sb.
    NASOBEK_KAUCE: 3,              // jistota + smluvní pokuta nejvýš 3 × nájemné – § 2254 odst. 1 OZ
    DEN_SPLATNOSTI: 5,             // nájemné předem do 5. dne období – § 2251 odst. 1 OZ
    VYPOVED_MESICU: 3,             // dluh za 3 měsíce = zvlášť závažné porušení – § 2291 odst. 2 OZ
    PREDZALOBNI_DNU: 7,            // výzva nejméně 7 dnů před žalobou – § 142a odst. 1 o. s. ř.

    /* § 2249 odst. 1 a 3 OZ: návrh na zvýšení nájemného */
    ZVYSENI: { pct: 20, let: 3, klidMesicu: 12, odpovedMesicu: 2, soudMesicu: 3, ucinnostMesic: 3 },
    /* § 2250 OZ: stavební úpravy – ročně nejvýš 10 % nákladů dohodou, 3,5 % bez dohody */
    STAVBA: { dohoda: 10, bezDohody: 3.5 },

    /* § 9 odst. 4 ZDP: výdaje procentem; přečteno ve znění pro roky 2026 a 2027, pro rok 2025 na webu Finanční správy */
    DAN: { pct: 30, strop: 600000, roky: [2025, 2026, 2027], tiskopis: '25 5405/P2, vzor 22 (za rok 2026)' },

    /* § 38g odst. 1 a 2 ZDP: od kterého roku, příjmy celkem a vedlejší příjmy zaměstnance v Kč; od roku 2027 zákon 180/2026 Sb. (§ 30 a 31) */
    PRIZNANI: [{ od: 2027, celkem: 100000, vedlejsi: 40000 }, { od: 2023, celkem: 50000, vedlejsi: 20000 }]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else koren.VYUCTOVANI_DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
