// Jádro přednášky „Platím telefonem“: kontrolní seznam (data + stav).
// Generuje tools/telefon_prednasky/sestav.py – neupravovat ručně. Bez DOM, test: node _test/telefon_prednasky_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        {
            "skupina": "⚙️ Jednou nastavit",
            "polozky": [
                ["zamek", "Zámek obrazovky otiskem, obličejem nebo kódem."],
                ["karta", "Karta v Peněžence přidaná z aplikace banky."],
                ["upozorneni", "Upozornění na každou platbu je zapnuté."],
                ["limity", "Limity karty podle toho, kolik opravdu utrácím."],
                ["nakupy", "Nákupy v Google Play / App Store jen s ověřením."],
                ["najit", "Vím, jak telefon zamknout na dálku (Pátrací centrum / Najít)."],
                ["linka", "Linku banky mám v kontaktech i na papíře."]
            ]
        },
        {
            "skupina": "🛒 Při každé platbě",
            "polozky": [
                ["castka", "Před přiložením zkontroluji částku na terminálu."],
                ["qr", "QR platbu skenuji v aplikaci banky a porovnám účet a částku."],
                ["webkarta", "QR kód ani odkaz, který chce číslo karty, nepoužiji."],
                ["kod", "Kód z SMS nikomu – ani „bance“, ani „policii“."],
                ["omylem", "Peníze „omylem“ nevracím sám – volám banku."],
                ["pujcit", "Odemčený telefon nepůjčuji."]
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
    else koren.PREDPLATBY = API;
})(this);
