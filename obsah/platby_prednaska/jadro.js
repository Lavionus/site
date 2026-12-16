// Jádro přednášky „Platím telefonem“: kontrolní seznam (data + stav), simulátor „Zaplatit, nebo stop?“ a cvičná faktura.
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

    // Simulátor „Zaplatit, nebo stop?“ – smyšlené situace. obrazovka.typ: sms | terminal | banka | web | prichozi
    const SCENARE = [
        { id: 'kod', kontext: '📞 Volá „bezpečnostní oddělení banky“: „Na váš účet někdo útočí. Pošleme vám kód, přečtěte nám ho.“',
          obrazovka: { typ: 'sms', hlava: 'Zprávy · Vaše banka', radky: ['Kód pro přidání karty *4821 do Apple Pay: 593018.', 'Kód nikomu nesdělujte, ani pracovníkovi banky.'] },
          spravne: 'stop', vysvetleni: 'Kód by přidal vaši kartu do telefonu podvodníka. Banka si o kód nikdy neřekne. Zavěsit a volat banku na číslo ze zadní strany karty.' },
        { id: 'pekarna', kontext: '🥖 Pekárna. Rohlíky a chleba za 86 Kč, prodavačka ukazuje na terminál.',
          obrazovka: { typ: 'terminal', hlava: 'Platební terminál', velke: '86,00 Kč', radky: ['Přiložte kartu nebo telefon'] },
          spravne: 'zaplatit', vysvetleni: 'Částka sedí. Odemknout telefon a přiložit.' },
        { id: 'kavarna', kontext: '☕ Kavárna. Na účtence je 129 Kč.',
          obrazovka: { typ: 'terminal', hlava: 'Platební terminál', velke: '1 290,00 Kč', radky: ['Přiložte kartu nebo telefon'] },
          spravne: 'stop', vysvetleni: 'Nula navíc. Ukažte obsluze, ať částku opraví. Odeslanou platbu vymáháte zpět mnohem hůř.' },
        { id: 'faktura', kontext: '🧾 Faktura za vodné: 1 450 Kč, účet 1234567890/0100, VS 2026031. Naskenovali jste QR kód z faktury.',
          obrazovka: { typ: 'banka', hlava: 'Aplikace banky · QR platba', velke: '1 450,00 Kč', radky: ['Na účet: 1234567890/0100', 'Variabilní symbol: 2026031', 'Příjemce: Vodárna Dolní Lhota'] },
          spravne: 'zaplatit', vysvetleni: 'Účet, částka i symbol sedí s fakturou. Můžete potvrdit.' },
        { id: 'parkovani', kontext: '🅿️ Parkovací automat. Přes původní nápis je nálepka: „Plaťte rychle QR kódem“.',
          obrazovka: { typ: 'web', hlava: 'parkovne-rychle.example', radky: ['Zaplaťte parkovné', 'Číslo karty: ____ ____ ____ ____', 'Platnost: __/__   CVC: ___'] },
          spravne: 'stop', vysvetleni: 'QR platba nikdy nechce číslo karty. Nálepka přes nálepku = podvod. Plaťte v aplikaci města nebo na automatu.' },
        { id: 'bazar', kontext: '🚲 Prodáváte kolo na bazaru. Kupec píše: „Peníze jsem poslal přes dopravce, přijměte je.“',
          obrazovka: { typ: 'sms', hlava: 'WhatsApp · Kupující', radky: ['Platba 4 500 Kč čeká na přijetí.', 'Klikněte a zadejte kartu: prevod-zasilky.example'] },
          spravne: 'stop', vysvetleni: 'K přijetí peněz stačí číslo účtu. Kdo chce údaje karty, chce vaše peníze.' },
        { id: 'pizza', kontext: '🍕 Kamarád Tomáš platil pizzu. Ukazuje vám QR ze své aplikace banky: „Pošli mi 180.“',
          obrazovka: { typ: 'banka', hlava: 'Aplikace banky · QR platba', velke: '180,00 Kč', radky: ['Příjemce: Tomáš Novák', 'Zpráva: pizza'] },
          spravne: 'zaplatit', vysvetleni: 'Jméno i částka sedí. Hotovo za pár vteřin.' },
        { id: 'omylem', kontext: '💸 Přišlo vám 5 000 Kč od neznámého. Hned volá muž: „Poslal jsem to omylem, vraťte mi to na tenhle jiný účet.“',
          obrazovka: { typ: 'prichozi', hlava: 'Aplikace banky · Příchozí platba', velke: '+ 5 000,00 Kč', radky: ['Od: neznámý účet', 'Zpráva: (bez zprávy)'] },
          spravne: 'stop', vysvetleni: 'Nevracejte sami, a už vůbec ne na jiný účet. Kontaktujte banku – vrácení zařídí ona. Může jít o podvod nebo praní peněz.' },
        { id: 'hodinky', kontext: '⌚ Trh. Jablka za 45 Kč, babička platí hodinkami.',
          obrazovka: { typ: 'terminal', hlava: 'Platební terminál', velke: '45,00 Kč', radky: ['Přiložte kartu nebo telefon'] },
          spravne: 'zaplatit', vysvetleni: 'Částka sedí. 2× boční tlačítko a přiložit hodinky.' }
    ];

    // Volba 'zaplatit' | 'stop' → vyhodnocení; neplatné číslo situace = null
    function vyhodnot(index, volba) {
        const s = SCENARE[index];
        if (!s || (volba !== 'zaplatit' && volba !== 'stop')) return null;
        return { spravne: volba === s.spravne, mel: s.spravne, vysvetleni: s.vysvetleni };
    }

    // Odpovědi (pole true/false/undefined) → součet a slovní hodnocení
    function souhrn(odpovedi) {
        const body = (odpovedi || []).filter(x => x === true).length, celkem = SCENARE.length;
        const slovo = body === celkem ? 'Výborně, podvodníci u vás nemají šanci! 🏆' : body >= celkem - 2 ? 'Dobře, jen pozor na detaily. 👍' : 'Projděte si to ještě jednou. 🔁';
        return { body, celkem, slovo };
    }

    // Cvičná faktura: údaje pro QR (QRPlatba.spayd) a co je vytištěné. podvrh = v kódu je 10× víc.
    const FAKTURA = { castka: 150, vs: '20260147', zprava: 'Cvicna platba - neodesilat', prijemce: 'Krouzek QR dilny' };
    function cvicnaPlatba(ucet, podvrh) {
        const castkaQR = podvrh ? FAKTURA.castka * 10 : FAKTURA.castka;
        return {
            platba: { ucet: String(ucet || '').trim(), castka: String(castkaQR), vs: FAKTURA.vs, zprava: FAKTURA.zprava, prijemce: FAKTURA.prijemce },
            vytistena: FAKTURA.castka, vKodu: castkaQR
        };
    }

    // Částka po česku: 1500 → „1 500,00 Kč“ (nezlomitelná mezera)
    function kc(n) {
        const [cele, des] = (Math.round((+n || 0) * 100) / 100).toFixed(2).split('.');
        return cele.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + des + ' Kč';
    }

    const API = { SCENARE, vyhodnot, souhrn, FAKTURA, cvicnaPlatba, kc, SEZNAM, VSECHNA_ID, nactiStav, ulozStav, prepni, pokrok };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    else koren.PREDPLATBY = API;
})(this);
