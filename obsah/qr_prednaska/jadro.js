// Jádro přednášky „QR kódy naplno“: obsah QR kódů podle typu, rozpoznání obsahu,
// hon na kódy a mapa částí kódu (anatomie). Bez DOM, test: node _test/qr_prednaska_test.js
// Platba se skládá přes qr_platba/jadro.js (window.QRPlatba), pokud je načtené.
(function (koren) {
    'use strict';

    const cista = s => String(s == null ? '' : s).trim();

    // Wi-Fi (formát ZXing): \ ; , : " se escapují zpětným lomítkem
    const escWifi = s => cista(s).replace(/([\\;,:"])/g, '\\$1');
    // vCard 3.0 / iCalendar: \ , ; a konce řádků
    const escVcard = s => cista(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

    function web(d) {
        let u = cista(d.adresa);
        if (!u) throw new Error('Doplňte adresu webu.');
        if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
        return u;
    }

    function text(d) {
        const t = cista(d.text);
        if (!t) throw new Error('Napište text zprávy.');
        return t;
    }

    function wifi(d) {
        const nazev = cista(d.nazev);
        if (!nazev) throw new Error('Doplňte název sítě (SSID).');
        const sif = d.sifrovani || 'WPA';
        if (sif !== 'nopass' && !cista(d.heslo)) throw new Error('Doplňte heslo, nebo zvolte síť bez hesla.');
        let s = 'WIFI:T:' + sif + ';S:' + escWifi(nazev) + ';';
        if (sif !== 'nopass') s += 'P:' + escWifi(d.heslo) + ';';
        if (d.skryta) s += 'H:true;';
        return s + ';';
    }

    function kontakt(d) {
        const jmeno = cista(d.jmeno), prijmeni = cista(d.prijmeni);
        if (!jmeno && !prijmeni) throw new Error('Doplňte aspoň jméno.');
        const r = ['BEGIN:VCARD', 'VERSION:3.0',
            'N:' + escVcard(prijmeni) + ';' + escVcard(jmeno) + ';;;',
            'FN:' + escVcard((jmeno + ' ' + prijmeni).trim())];
        if (cista(d.firma)) r.push('ORG:' + escVcard(d.firma));
        if (cista(d.telefon)) r.push('TEL;TYPE=CELL:' + cista(d.telefon).replace(/[^\d+]/g, ''));
        if (cista(d.email)) r.push('EMAIL:' + cista(d.email));
        if (cista(d.web)) r.push('URL:' + cista(d.web));
        if (cista(d.poznamka)) r.push('NOTE:' + escVcard(d.poznamka));
        r.push('END:VCARD');
        return r.join('\n');
    }

    function souradnice(d) {
        const lat = parseFloat(String(d.sirka).replace(',', '.'));
        const lon = parseFloat(String(d.delka).replace(',', '.'));
        if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
            throw new Error('Souřadnice nejsou platné (např. 50.0875 a 14.4213).');
        return { lat: +lat.toFixed(6), lon: +lon.toFixed(6) };
    }

    // Místo: odkaz na Mapy.com (funguje na Androidu i iPhonu), nebo čisté geo: (hlavně Android)
    function misto(d) {
        const { lat, lon } = souradnice(d);
        if (d.format === 'geo') return 'geo:' + lat + ',' + lon;
        return 'https://mapy.com/fnc/v1/showmap?mapset=basic&center=' + lon + ',' + lat + '&zoom=17&marker=true';
    }

    const cislo = s => cista(s).replace(/[^\d+]/g, '');

    function sms(d) {
        if (!cislo(d.telefon)) throw new Error('Doplňte telefonní číslo.');
        return 'SMSTO:' + cislo(d.telefon) + ':' + cista(d.zprava);
    }

    function telefon(d) {
        if (!cislo(d.telefon)) throw new Error('Doplňte telefonní číslo.');
        return 'tel:' + cislo(d.telefon);
    }

    function email(d) {
        const adr = cista(d.adresa);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adr)) throw new Error('E-mailová adresa není platná.');
        const p = [];
        if (cista(d.predmet)) p.push('subject=' + encodeURIComponent(cista(d.predmet)));
        if (cista(d.zprava)) p.push('body=' + encodeURIComponent(cista(d.zprava)));
        return 'mailto:' + adr + (p.length ? '?' + p.join('&') : '');
    }

    // Událost do kalendáře: začátek „RRRR-MM-DDTHH:MM“ (místní čas), délka v minutách
    function casIcal(s) {
        const m = cista(s).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
        if (!m) return null;
        return { t: m[1] + m[2] + m[3] + 'T' + m[4] + m[5] + '00', d: new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) };
    }
    function ical(dt) {
        const p = n => String(n).padStart(2, '0');
        return dt.getFullYear() + p(dt.getMonth() + 1) + p(dt.getDate()) + 'T' + p(dt.getHours()) + p(dt.getMinutes()) + '00';
    }
    function udalost(d) {
        const nazev = cista(d.nazev);
        if (!nazev) throw new Error('Doplňte název události.');
        const z = casIcal(d.zacatek);
        if (!z) throw new Error('Doplňte datum a čas začátku.');
        const delka = Math.max(5, parseInt(d.delka, 10) || 60);
        const k = new Date(z.d.getTime() + delka * 60000);
        const r = ['BEGIN:VEVENT', 'SUMMARY:' + escVcard(nazev), 'DTSTART:' + z.t, 'DTEND:' + ical(k)];
        if (cista(d.misto)) r.push('LOCATION:' + escVcard(d.misto));
        if (cista(d.popis)) r.push('DESCRIPTION:' + escVcard(d.popis));
        r.push('END:VEVENT');
        return r.join('\n');
    }

    function platba(d) {
        const QP = koren.QRPlatba || (typeof require === 'function' ? require('../qr_platba/jadro.js') : null);
        if (!QP) throw new Error('Chybí modul QR platby.');
        if (!cista(d.ucet)) throw new Error('Doplňte číslo účtu (např. 123456789/0800).');
        return QP.spayd({ ucet: d.ucet, castka: d.castka, vs: d.vs, zprava: d.zprava, prijemce: d.prijemce });
    }

    const TYPY = [
        { id: 'web', emoji: '🌐', nazev: 'Odkaz na web', fn: web },
        { id: 'text', emoji: '💬', nazev: 'Text', fn: text },
        { id: 'wifi', emoji: '📶', nazev: 'Wi-Fi', fn: wifi },
        { id: 'kontakt', emoji: '📇', nazev: 'Kontakt', fn: kontakt },
        { id: 'platba', emoji: '💳', nazev: 'QR platba', fn: platba },
        { id: 'misto', emoji: '📍', nazev: 'Místo na mapě', fn: misto },
        { id: 'udalost', emoji: '📅', nazev: 'Událost', fn: udalost },
        { id: 'sms', emoji: '✉️', nazev: 'SMS', fn: sms },
        { id: 'email', emoji: '📧', nazev: 'E-mail', fn: email },
        { id: 'telefon', emoji: '📞', nazev: 'Zavolat', fn: telefon }
    ];

    // Obsah QR kódu podle typu; chyba vstupu = výjimka s českou zprávou
    function obsah(typ, data) {
        const t = TYPY.find(x => x.id === typ);
        if (!t) throw new Error('Neznámý typ kódu: ' + typ);
        return t.fn(data || {});
    }

    // Co telefon s načteným obsahem udělá – pro hon na kódy a „co je uvnitř“
    function rozpoznej(s) {
        const t = String(s || '');
        let m;
        if (/^SPD\*/.test(t)) {
            const acc = (t.match(/\*ACC:([^*+]+)/) || [])[1] || '?';
            const am = (t.match(/\*AM:([^*]+)/) || [])[1];
            return { typ: 'platba', popis: 'QR platba na účet ' + acc + (am ? ', částka ' + am.replace('.', ',') + ' Kč' : ''), pozor: 'Banka jen předvyplní příkaz – účet a částku zkontrolujte.' };
        }
        if (/^WIFI:/i.test(t)) {
            const ssid = (t.match(/(?:^WIFI:|;)S:((?:\\.|[^;])*)/i) || [])[1] || '';
            return { typ: 'wifi', popis: 'Připojení k Wi-Fi „' + ssid.replace(/\\(.)/g, '$1') + '“', pozor: '' };
        }
        if (/^BEGIN:VCARD/i.test(t)) {
            const fn = (t.match(/\nFN:(.*)/) || [])[1] || '';
            return { typ: 'kontakt', popis: 'Kontakt „' + fn.replace(/\\(.)/g, '$1') + '“ do adresáře', pozor: '' };
        }
        if (/^BEGIN:VEVENT/i.test(t)) {
            const su = (t.match(/\nSUMMARY:(.*)/) || [])[1] || '';
            return { typ: 'udalost', popis: 'Událost „' + su.replace(/\\(.)/g, '$1') + '“ do kalendáře', pozor: '' };
        }
        if ((m = t.match(/^SMSTO:([^:]*):?/i))) return { typ: 'sms', popis: 'Předvyplněná SMS na číslo ' + m[1], pozor: 'Odeslání vždy potvrzujete vy – u neznámého čísla neodesílejte.' };
        if ((m = t.match(/^tel:(.*)/i))) return { typ: 'telefon', popis: 'Vytočení čísla ' + m[1], pozor: '' };
        if ((m = t.match(/^mailto:([^?]*)/i))) return { typ: 'email', popis: 'Nový e-mail na ' + m[1], pozor: '' };
        if (/^geo:/i.test(t) || /^https:\/\/mapy\.com\/fnc\//i.test(t)) return { typ: 'misto', popis: 'Místo na mapě', pozor: '' };
        if ((m = t.match(/^https?:\/\/([^/?#:]+)/i))) {
            const host = m[1].toLowerCase();
            const r = { typ: 'web', popis: 'Odkaz na web ' + host, pozor: '' };
            if (/\.(example|invalid|test)$/.test(host)) r.pozor = 'Smyšlená ukázková adresa – nikam nevede.';
            else if (/^http:/i.test(t)) r.pozor = 'Nešifrované spojení (http) – nic tam nezadávejte.';
            return r;
        }
        if (/^otpauth:/i.test(t)) return { typ: 'tajne', popis: 'Tajný klíč pro dvoufázové ověření', pozor: 'Nikomu neukazujte – kdo ho má, generuje vaše kódy.' };
        if (/^LPA:/i.test(t)) return { typ: 'tajne', popis: 'Aktivace eSIM', pozor: 'Je to jako SIM karta – nikomu ji nedávejte.' };
        return { typ: 'text', popis: 'Obyčejný text', pozor: '' };
    }

    // ── Hon na kódy (workshop). Odkaz na web doplní stránka podle své adresy. ──
    const PODVODNA_ADRESA = 'https://ceska-posta-doplatek.example/zaplatit?zasilka=CZ4821';
    function hon(adresaWebu) {
        return [
            { cislo: 1, obsah: 'Výborně! Tvoje čtečka funguje. 🎉\nTajné slovo dílny: ČTVEREČEK',
              otazka: 'Co vám telefon ukázal?', odpoved: 'Obyčejný text se smajlíkem – QR kód nemusí vést na internet. Funguje i bez signálu.' },
            { cislo: 2, obsah: adresaWebu || 'https://lavionus.github.io/site/#obsah/prednasky.html',
              otazka: 'Kam vede odkaz? Přečtěte adresu dřív, než ji otevřete.', odpoved: 'Na rozcestník přednášek. Telefon ukáže adresu – tu čtěte vždy, hlavně část před prvním lomítkem.' },
            { cislo: 3, obsah: wifi({ nazev: 'QR-Dilna', heslo: 'ctverecek2026' }),
              otazka: 'Co vám telefon nabídl?', odpoved: 'Připojení k Wi-Fi „QR-Dilna“ i s heslem. Síť tu ve skutečnosti není – doma takhle hostům ušetříte diktování hesla.' },
            { cislo: 4, obsah: kontakt({ jmeno: 'Kvído', prijmeni: 'Čtvereček', firma: 'QR dílna', email: 'kvido@example.com', poznamka: 'Smyšlený kontakt z přednášky – klidně ho smažte.' }),
              otazka: 'Co se stane, když kód naskenujete?', odpoved: 'Telefon nabídne uložit kontakt – jméno, firmu, e-mail. Takhle funguje vizitka v QR kódu.' },
            { cislo: 5, obsah: misto({ sirka: 50.08752, delka: 14.42124 }),
              otazka: 'Kam vás kód pošle?', odpoved: 'Na Staroměstské náměstí v Praze, rovnou do mapy. Hodí se na pozvánky a do zpráv „sejdeme se tady“.' },
            { cislo: 6, obsah: PODVODNA_ADRESA,
              otazka: 'Kód je nalepený na „výzvě k doplatku poštovného“. Zaplatíte?', odpoved: 'Ne! Česká pošta má adresu ceskaposta.cz – tohle je cizí web, jen má poštu v názvu. (Ukázková adresa .example nikam nevede.)' }
        ];
    }

    // ── Anatomie: druh každého modulu matice (n × n) ──
    // 'hledaci' (3 rohové čtverce + oddělovač), 'casovani', 'zarovnani', 'format', 'verze', 'data'
    const ZAROVNANI = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
    function mapaCasti(n) {
        const verze = (n - 17) / 4;
        const m = Array.from({ length: n }, () => Array(n).fill('data'));
        const nastav = (r, c, v) => { if (r >= 0 && c >= 0 && r < n && c < n) m[r][c] = v; };
        for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]])
            for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) nastav(r0 + r, c0 + c, 'hledaci');
        for (let i = 8; i < n - 8; i++) { m[6][i] = 'casovani'; m[i][6] = 'casovani'; }
        const poz = ZAROVNANI[verze - 1] || [];
        for (const r of poz) for (const c of poz) {
            if ((r < 9 && c < 9) || (r < 9 && c > n - 10) || (r > n - 10 && c < 9)) continue;
            for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) m[r + a][c + b] = 'zarovnani';
        }
        for (let i = 0; i <= 8; i++) {
            if (m[8][i] !== 'casovani') m[8][i] = 'format';
            if (m[i][8] !== 'casovani') m[i][8] = 'format';
        }
        for (let i = 0; i < 8; i++) { m[8][n - 1 - i] = 'format'; m[n - 1 - i][8] = 'format'; }
        if (verze >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { m[i][n - 11 + j] = 'verze'; m[n - 11 + j][i] = 'verze'; }
        return m;
    }

    // Kapacita (bajty, UTF-8) pro úroveň opravy chyb – orientační tabulka pro verze 1–10 a 40
    const KAPACITA = { L: [17, 32, 53, 78, 106, 134, 154, 192, 230, 271], M: [14, 26, 42, 62, 84, 106, 122, 152, 180, 213],
        Q: [11, 20, 32, 46, 60, 74, 86, 108, 130, 151], H: [7, 14, 24, 34, 44, 58, 64, 84, 98, 119] };
    const KAPACITA_40 = { L: 2953, M: 2331, Q: 1663, H: 1273 };
    const OPRAVA = { L: 7, M: 15, Q: 25, H: 30 };

    const API = { TYPY, obsah, rozpoznej, hon, PODVODNA_ADRESA, mapaCasti, KAPACITA, KAPACITA_40, OPRAVA,
        escWifi, escVcard, web, text, wifi, kontakt, misto, sms, telefon, email, udalost, platba };
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    else koren.PREDQR = API;
})(typeof window !== 'undefined' ? window : globalThis);
