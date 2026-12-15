// Jádro přednášky „Méně času na telefonu“: kontrolní seznam (data + stav) a kalkulačka času.
// Generuje tools/telefon_prednasky/sestav.py – neupravovat ručně. Bez DOM, test: node _test/telefon_prednasky_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        {
            "skupina": "⚙️ Nastavit",
            "polozky": [
                ["prehled", "Vím, kolik času denně trávím na telefonu."],
                ["oznameni", "Vypnutá zbytečná oznámení a odznaky."],
                ["souhrn", "Souhrn oznámení (iPhone) / ztlumené kategorie (Android)."],
                ["nerusit", "Nerušit s výjimkou pro rodinu."],
                ["spanek", "Režim spánku / Večerka podle času."],
                ["plocha", "První obrazovka jen nástroje."],
                ["casovac", "Časovač na aplikaci, která mi bere nejvíc času."]
            ]
        },
        {
            "skupina": "🗓️ Výzva na týden",
            "polozky": [
                ["jidlo", "Telefon ne u jídla – celá rodina."],
                ["loznice", "Nabíjet mimo ložnici."],
                ["rano", "Ráno prvních 20 minut bez zpráv a sítí."],
                ["den", "Jeden den bez sociálních sítí."],
                ["prochazka", "Jedna procházka bez telefonu v ruce."],
                ["porovnat", "Za týden porovnat čas u obrazovky."]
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

    // Kalkulačka času: hodiny denně na telefonu, minuty denně, které chci ušetřit
    function kalkulacka(hodinDenne, usporaMin) {
        const h = Math.min(24, Math.max(0, +hodinDenne || 0)), u = Math.min(h * 60, Math.max(0, +usporaMin || 0));
        const rocneHodin = h * 365, usporaHodin = u / 60 * 365;
        return {
            tydne: h * 7,
            rocneHodin,
            rocneDni: rocneHodin / 24,
            podilBdeleho: Math.round(h / 16 * 100),          // 16 h bdělého dne
            za50letRoku: rocneHodin * 50 / 24 / 365,
            usporaHodin,
            usporaKnih: Math.floor(usporaHodin / 8),         // kniha ≈ 8 h čtení
            usporaFilmu: Math.floor(usporaHodin / 2)          // film ≈ 2 h
        };
    }
    // Česká čísla: 1 desetinné místo, desetinná čárka, mezera v tisících
    function cislo(x, des) {
        const t = (Math.round(x * 10 ** (des || 0)) / 10 ** (des || 0)).toFixed(des || 0).replace('.', ',');
        return t.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    }

    const API = { kalkulacka, cislo, SEZNAM, VSECHNA_ID, nactiStav, ulozStav, prepni, pokrok };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    else koren.PREDKLID = API;
})(this);
