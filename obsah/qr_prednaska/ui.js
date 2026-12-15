// Živé QR kódy přednášky „QR kódy naplno“: úvodní kód, anatomie, ukázky, hon na kódy,
// dílna (vlastní kód) a pokus se zakrytím. Kódy se kreslí jako inline SVG – přežijí
// klonování do přehledu slidů i do tisku podkladů. Logika obsahu je v jadro.js (PREDQR).
(function () {
    'use strict';
    const J = window.PREDQR;
    if (!J || typeof qrcode !== 'function') return;
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

    const TICHA = 4;   // tichá zóna v modulech
    const BARVY = { hledaci: '#ec4899', casovani: '#f59e0b', zarovnani: '#22d3ee', format: '#22c55e', verze: '#a78bfa', data: '#334155' };
    const SVETLE = { hledaci: '#fce7f3', casovani: '#fef3c7', zarovnani: '#cffafe', format: '#dcfce7', verze: '#ede9fe', data: '#ffffff' };

    function matice(text, uroven, verze) {
        const q = qrcode(verze || 0, uroven || 'M');
        q.addData(text);
        q.make();
        return q;
    }

    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // SVG kódu. o.casti = obarvit části (anatomie), o.zakryt = podíl plochy kódu pod „logem“ (0–0,35)
    function svg(q, o) {
        o = o || {};
        const n = q.getModuleCount(), w = n + 2 * TICHA;
        const mapa = o.casti ? J.mapaCasti(n) : null;
        const cesty = {};
        const pridej = (barva, x, y) => { (cesty[barva] = cesty[barva] || []).push('M' + (x + TICHA) + ' ' + (y + TICHA) + 'h1v1h-1z'); };
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
            const tmavy = q.isDark(r, c);
            if (mapa) pridej(tmavy ? BARVY[mapa[r][c]] : SVETLE[mapa[r][c]], c, r);
            else if (tmavy) pridej('#000', c, r);
        }
        let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + w + '" shape-rendering="crispEdges" role="img"' +
            (o.titulek ? ' aria-label="' + esc(o.titulek) + '"' : '') + '><rect width="' + w + '" height="' + w + '" fill="#fff"/>';
        for (const b in cesty) s += '<path fill="' + b + '" d="' + cesty[b].join('') + '"/>';
        if (mapa) s += '<rect x="0.25" y="0.25" width="' + (w - 0.5) + '" height="' + (w - 0.5) + '" fill="none" stroke="#ef4444" stroke-width="0.35" stroke-dasharray="1 0.7"/>' +
            '<rect x="' + TICHA + '" y="' + TICHA + '" width="' + n + '" height="' + n + '" fill="none" stroke="#ef4444" stroke-width="0.12" stroke-dasharray="0.5 0.5"/>';
        if (o.zakryt > 0) {
            const a = Math.min(Math.sqrt(o.zakryt) * n, n - 18), x = (w - a) / 2;
            s += '<rect x="' + x + '" y="' + x + '" width="' + a + '" height="' + a + '" rx="' + (a * 0.18) + '" fill="#6366f1" stroke="#fff" stroke-width="0.6"/>' +
                '<text x="' + (w / 2) + '" y="' + (w / 2) + '" font-size="' + (a * 0.55) + '" text-anchor="middle" dominant-baseline="central">🙂</text>';
        }
        return s + '</svg>';
    }

    function vykresli(el, text, o) {
        o = o || {};
        try {
            const q = matice(text, o.uroven || el.dataset.uroven || 'M', o.verze);
            el.innerHTML = svg(q, Object.assign({ titulek: text }, o));
            el.dataset.text = text;
            return q;
        } catch (e) {
            el.innerHTML = '<div class="qr-chyba">Kód se nevešel</div>';
            return null;
        }
    }

    const koren = new URL('..', location.href).href;   // kořen webu (o úroveň nad obsah/)

    // Statické ukázky a úvodní kód
    document.querySelectorAll('[data-qr]').forEach(el => vykresli(el, el.dataset.qr));
    document.querySelectorAll('[data-qr-stranka]').forEach(el => vykresli(el, koren + '#' + el.dataset.qrStranka, { uroven: 'L' }));

    // Anatomie
    const anat = document.getElementById('anatomie');
    let obarvit = true;
    function anatomie() { if (anat) vykresli(anat, koren, { uroven: 'M', casti: obarvit }); }
    anatomie();
    const prep = document.getElementById('anatomie-prepni');
    if (prep) prep.onclick = () => { obarvit = !obarvit; anatomie(); };

    // Hon na kódy
    const HON = J.hon(koren + '#obsah/prednasky.html');
    document.querySelectorAll('[data-hon]').forEach(box => {
        box.dataset.hon.split(',').map(Number).forEach(cislo => {
            const h = HON.find(x => x.cislo === cislo);
            if (!h) return;
            const k = document.createElement('div');
            k.className = 'hon-karta';
            const qb = document.createElement('div');
            qb.className = 'qr-box';
            vykresli(qb, h.obsah, { uroven: 'M' });
            const cis = document.createElement('span');
            cis.className = 'hon-cislo';
            cis.textContent = cislo;
            const ot = document.createElement('p');
            ot.className = 'hon-otazka';
            ot.textContent = h.otazka;
            const d = document.createElement('details');
            d.className = 'kviz';
            const su = document.createElement('summary');
            su.textContent = 'Odpověď';
            const od = document.createElement('p');
            od.textContent = h.odpoved;
            d.append(su, od);
            k.append(cis, qb, ot, d);
            box.append(k);
        });
    });

    // ── Dílna: vlastní kód ──
    const za = (dny, hod) => { const d = new Date(); d.setDate(d.getDate() + dny); d.setHours(hod, 0, 0, 0);
        const p = x => String(x).padStart(2, '0');
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':00'; };
    // [klíč, popisek, výchozí hodnota, typ pole | volby, nápověda]
    const POLE = {
        web: [['adresa', 'Adresa webu', koren, 'url']],
        text: [['text', 'Text zprávy', 'Ahoj! Tohle je tajná zpráva z QR dílny. 🙂', 'textarea']],
        wifi: [['nazev', 'Název sítě (SSID)', 'Babicka-host'], ['heslo', 'Heslo', 'slunecnice-2026'],
            ['sifrovani', 'Zabezpečení', 'WPA', [['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP (staré)'], ['nopass', 'Bez hesla']]]],
        kontakt: [['jmeno', 'Jméno', 'Kvído'], ['prijmeni', 'Příjmení', 'Čtvereček'], ['telefon', 'Telefon', '', 'tel', '+420 …'],
            ['email', 'E-mail', 'kvido@example.com', 'email'], ['firma', 'Firma / škola', 'QR dílna']],
        platba: [['ucet', 'Číslo účtu', '', 'text', 'vlastní účet, např. 123456789/0800'], ['castka', 'Částka (Kč)', '150'],
            ['vs', 'Variabilní symbol', ''], ['zprava', 'Zpráva pro příjemce', 'Na vylet'], ['prijemce', 'Jméno příjemce', '']],
        misto: [['sirka', 'Zeměpisná šířka', '50.08752'], ['delka', 'Zeměpisná délka', '14.42124'],
            ['format', 'Formát', 'mapy', [['mapy', 'Odkaz na Mapy.com (všude)'], ['geo', 'geo: (hlavně Android)']]]],
        udalost: [['nazev', 'Název', 'Opakování QR dílny'], ['zacatek', 'Začátek', za(7, 17), 'datetime-local'],
            ['delka', 'Délka (minuty)', '60', 'number'], ['misto', 'Místo', 'Knihovna']],
        sms: [['telefon', 'Číslo', '', 'tel', '+420 …'], ['zprava', 'Text SMS', 'Jsem na místě, kde jsi?']],
        email: [['adresa', 'Komu', '', 'email', 'jmeno@domena.cz'], ['predmet', 'Předmět', 'Podklady z přednášky'], ['zprava', 'Text', 'Dobrý den, prosím o podklady.', 'textarea']],
        telefon: [['telefon', 'Číslo', '', 'tel', '+420 …']]
    };
    const typy = document.getElementById('dilna-typy');
    const form = document.getElementById('dilna-form');
    const dq = document.getElementById('dilna-qr');
    let typ = 'web', aktualni = '';

    function postavForm() {
        form.innerHTML = '';
        POLE[typ].forEach(([k, popis, vychozi, druh, napoveda]) => {
            const l = document.createElement('label');
            const sp = document.createElement('span');
            sp.textContent = popis;
            let i;
            if (Array.isArray(druh)) {
                i = document.createElement('select');
                druh.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; i.append(o); });
            } else if (druh === 'textarea') {
                i = document.createElement('textarea');
                i.rows = 3;
            } else {
                i = document.createElement('input');
                i.type = druh || 'text';
            }
            i.name = k;
            i.value = vychozi;
            if (napoveda) i.placeholder = napoveda;
            l.append(sp, i);
            form.append(l);
        });
        prekresli();
    }

    function prekresli() {
        const d = {};
        form.querySelectorAll('[name]').forEach(i => { d[i.name] = i.value; });
        const chyba = document.getElementById('dilna-chyba');
        try {
            aktualni = J.obsah(typ, d);
            const q = vykresli(dq, aktualni, { uroven: 'M' });
            if (!q) throw new Error('Obsah je na QR kód moc dlouhý.');
            chyba.hidden = true;
            dq.classList.remove('neplatny');
            const r = J.rozpoznej(aktualni);
            document.getElementById('dilna-popis').textContent = '📲 ' + r.popis + (r.pozor ? ' – ' + r.pozor : '');
            document.getElementById('dilna-text').textContent = aktualni;
        } catch (e) {
            aktualni = '';
            chyba.textContent = '✋ ' + e.message;
            chyba.hidden = false;
            dq.classList.add('neplatny');
            document.getElementById('dilna-popis').textContent = '';
            document.getElementById('dilna-text').textContent = '';
        }
    }

    if (typy && form && dq) {
        J.TYPY.forEach(t => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'nav-btn';
            b.dataset.typ = t.id;
            b.setAttribute('role', 'tab');
            b.textContent = t.emoji + ' ' + t.nazev;
            b.onclick = () => {
                typ = t.id;
                typy.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
                postavForm();
            };
            typy.append(b);
        });
        typy.firstChild.setAttribute('aria-selected', 'true');
        form.addEventListener('input', prekresli);
        postavForm();

        // Zvětšení přes celou obrazovku (klik nebo Esc zavře)
        document.getElementById('dilna-zvetsi').onclick = () => {
            if (!aktualni) return;
            const ov = document.createElement('div');
            ov.className = 'qr-cela';
            ov.innerHTML = dq.innerHTML + '<p>Klikněte nebo Esc pro zavření</p>';
            const zavri = () => { ov.remove(); removeEventListener('keydown', klav, true); };
            const klav = e => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); zavri(); } };
            ov.onclick = zavri;
            addEventListener('keydown', klav, true);
            document.body.append(ov);
        };

        // Uložení PNG (10 px na modul)
        document.getElementById('dilna-png').onclick = () => {
            if (!aktualni) return;
            const q = matice(aktualni, 'M'), n = q.getModuleCount(), px = 10, w = (n + 2 * TICHA) * px;
            const cv = document.createElement('canvas');
            cv.width = cv.height = w;
            const g = cv.getContext('2d');
            g.fillStyle = '#fff'; g.fillRect(0, 0, w, w);
            g.fillStyle = '#000';
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + TICHA) * px, (r + TICHA) * px, px, px);
            const a = document.createElement('a');
            a.download = 'qr-' + typ + '.png';
            a.href = cv.toDataURL('image/png');
            a.click();
        };
    }

    // ── Pokus: zakrytí „logem“ – pevná verze 6 (41 × 41), ať je zakrytí u všech úrovní stejně velké ──
    const pq = document.getElementById('pokus-qr');
    const slider = document.getElementById('pokus-zakryti');
    const urovne = document.getElementById('pokus-urovne');
    let pu = 'H';
    function pokus() {
        const p = +slider.value / 100;
        document.getElementById('pokus-procent').textContent = slider.value + ' %';
        urovne.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === pu)));
        vykresli(pq, 'Kód přežil! 💪 Oprava chyb funguje.', { uroven: pu, verze: 6, zakryt: p });
    }
    if (pq && slider && urovne) {
        slider.addEventListener('input', pokus);
        urovne.addEventListener('click', e => { const b = e.target.closest('button[data-u]'); if (b) { pu = b.dataset.u; pokus(); } });
        pokus();
    }

    window.QR_PREDNASKA_UI = { matice, svg, vykresli, koren, prekresli: () => prekresli(), nastavTyp: id => typy.querySelector('[data-typ="' + id + '"]').click() };
})();
