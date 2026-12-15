// Jádro přednášky „Doprava bez stresu“: kontrolní seznam (data + stav).
// Generuje tools/telefon_prednasky/sestav.py – neupravovat ručně. Bez DOM, test: node _test/telefon_prednasky_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        {
            "skupina": "⚙️ Jednou nastavit",
            "polozky": [
                ["spojeni", "Aplikace na spojení (IDOS, Mapy.com nebo Google Mapy)."],
                ["oblibene", "Oblíbená místa: Domů, Práce či Škola, K lékaři."],
                ["dopravce", "Aplikace dopravce, kterým jezdím nejčastěji, i se slevou."],
                ["mhd", "Aplikace MHD mého města."],
                ["parkovani", "Parkovací aplikace s mou SPZ (když jezdím autem)."],
                ["offline", "Offline mapa okolí domova a cíle cesty."],
                ["sdileni", "S rodinou máme domluvené sdílení cesty."]
            ]
        },
        {
            "skupina": "🧳 Před cestou",
            "polozky": [
                ["baterie", "Nabitý telefon nebo powerbanka."],
                ["jizdenka", "Jízdenka stažená a otevřená ještě se signálem."],
                ["zpozdeni", "Zkontrolované zpoždění a nástupiště."],
                ["znamka", "Platná dálniční známka (edalnice.cz)."],
                ["asistence", "Číslo asistence pojišťovny v kontaktech (cesta do ciziny)."],
                ["papir", "Nejdůležitější čísla i na papíře."]
            ]
        }
    ];

    const VSECHNA_ID = SEZNAM.flatMap(s => s.polozky.map(p => p[0]));

    // Uložený stav (JSON pole id) → Set platných id; poškozená data = prázdný stav.
    function nactiStav(text) {
        let pole;
        try { pole = JSON.parse(text || '[]'); } catch (e) { return new Set(); }
        if (!Array.isArray(pole)) return new Set();
        return new Set(pole.filter(id => VSECHNA_ID.includes(id)));
    }

    function ulozStav(stav) {
        return JSON.stringify(VSECHNA_ID.filter(id => stav.has(id)));
    }

    function prepni(stav, id, zapnout) {
        const novy = new Set(stav);
        if (!VSECHNA_ID.includes(id)) return novy;
        if (zapnout) novy.add(id); else novy.delete(id);
        return novy;
    }

    function pokrok(stav) {
        const celkem = VSECHNA_ID.length;
        const hotovo = VSECHNA_ID.filter(id => stav.has(id)).length;
        return { hotovo, celkem, procent: Math.round(hotovo / celkem * 100) };
    }

    const API = { SEZNAM, VSECHNA_ID, nactiStav, ulozStav, prepni, pokrok };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    else koren.PREDDOPRAVA = API;
})(this);
