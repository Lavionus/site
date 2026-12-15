// Jádro přednášky „Mluv místo psaní“: kontrolní seznam (data + stav) a stopky soutěže.
// Generuje tools/telefon_prednasky/sestav.py – neupravovat ručně. Bez DOM, test: node _test/telefon_prednasky_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        {
            "skupina": "⚙️ Příprava",
            "polozky": [
                ["asistent", "Asistent jde spustit (Android: Gemini, iPhone: Siri anglicky nebo aplikace Google)."],
                ["jazyk", "Asistent nastavený na češtinu (kde to jde), povolený mikrofon."],
                ["osloveni", "Vím, jak ho zavolat: podržet boční tlačítko, nebo „Hey Google“ / „Hey Siri“."]
            ]
        },
        {
            "skupina": "🏁 Úkoly jen přes asistenta",
            "polozky": [
                ["minutka", "Minutka na 3 minuty."],
                ["budik", "Budík na zítra 6:45 (pak ho smažte)."],
                ["pripominka", "Připomínka „zalít kytky“ na zítra v 18:00."],
                ["vypocet", "Kolik je 18 % z 2 400?"],
                ["prevod", "Kolik je 75 eur v korunách?"],
                ["pocasi", "Jaké bude zítra počasí tady?"],
                ["navigace", "Cesta pěšky na nejbližší nádraží (jen zobrazit)."],
                ["svitilna", "Zapnout a zase vypnout svítilnu."],
                ["vanoce", "Kolik dní zbývá do Vánoc?"],
                ["zprava", "Poslat sousedovi přes asistenta zprávu „jsem na cestě“."]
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

    // Stopky soutěže: ms → „m:ss“
    function formatCas(ms) {
        const s = Math.max(0, Math.floor((+ms || 0) / 1000));
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
    const LIMIT_SOUTEZE_MS = 5 * 60 * 1000;

    const API = { formatCas, LIMIT_SOUTEZE_MS, SEZNAM, VSECHNA_ID, nactiStav, ulozStav, prepni, pokrok };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    else koren.PREDHLAS = API;
})(this);
