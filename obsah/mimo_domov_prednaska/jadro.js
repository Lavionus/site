// Jádro přednášky „Internet mimo domov“: kontrolní seznam (data + stav).
// Bez DOM, test: node _test/mimo_domov_prednaska_test.js
(function (koren) {
    'use strict';

    const SEZNAM = [
        { skupina: '📱 Jednou nastavit v telefonu', polozky: [
            ['zamek', 'Zámek obrazovky: PIN aspoň 6 číslic, otisk nebo obličej.'],
            ['najit', 'Najít (iPhone) / Pátrací centrum (Android) je zapnuté.'],
            ['ochrana-kradeze', 'Ochrana odcizených zařízení (iPhone) / Ochrana pro případ krádeže (Android) je zapnutá.'],
            ['auto-wifi', 'Automatické připojování k otevřeným sítím je vypnuté.'],
            ['airdrop', 'AirDrop / Quick Share jen pro kontakty.'],
            ['upozorneni', 'Obsah SMS se na zamčené obrazovce nezobrazuje.'],
            ['papirek', 'Číslo na banku a operátora mám i na papírku.']
        ] },
        { skupina: '🚶 Vždy mimo domov', polozky: [
            ['data', 'Banka, platby a hesla jen přes mobilní data.'],
            ['nazev-site', 'Název Wi-Fi ověřuji, přihlášení k Wi-Fi nedám heslo ani kartu.'],
            ['nabijecka', 'Nabíjím vlastní nabíječkou nebo powerbankou, cizímu USB nic nepovolím.'],
            ['pin', 'PIN zakrývám, telefon nenechávám na stole.'],
            ['odhlasit', 'Z cizího počítače se vždy odhlásím.'],
            ['qr', 'Po načtení QR kódu kontroluji adresu.'],
            ['sdileni', 'Nesdílím, že nejsem doma, ani fotky dokladů, vstupenek a klíčů.']
        ] }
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
    else koren.PREDMIMO = API;
})(this);
