// Jádro přednášky „Telefon jako druhá paměť“: kontrolní seznam (data + stav).
// Generuje tools/telefon_prednasky/sestav.py – neupravovat ručně. Bez DOM, test: node _test/telefon_prednasky_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        {
            "skupina": "⚙️ Jednou nastavit",
            "polozky": [
                ["zaloha", "Záloha fotek je zapnutá (Google Fotky / Fotky na iCloudu)."],
                ["zamek", "Vím, kde je uzamčená složka (skryté album) – kopie dokladů jsou tam."],
                ["alba", "Mám album „Záruky“ a další podle potřeby."],
                ["terminy", "STK, pojistka a platnost dokladů jsou v kalendáři s upozorněním předem."],
                ["opakovane", "Opakované připomínky: léky, filtry, zalévání."],
                ["parkovani", "Umím uložit místo parkování."],
                ["hesla", "Hesla a PIN nemám v poznámkách, kontaktech ani na fotkách."]
            ]
        },
        {
            "skupina": "📸 Pokaždé",
            "polozky": [
                ["uctenka", "Větší nákup: vyfotit účtenku a záruční list."],
                ["stitek", "Před servisem či nákupem dílu: vyfotit typový štítek."],
                ["zapojeni", "Před rozebráním: vyfotit zapojení."],
                ["garaz", "V garáži: vyfotit patro a sloup."],
                ["pripominka", "Úkol hned jako připomínka s časem nebo místem."],
                ["uklid", "Jednou za měsíc promazat snímky obrazovky."]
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
    else koren.PREDPAMET = API;
})(this);
