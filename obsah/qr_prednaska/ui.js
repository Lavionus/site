// Živé QR kódy přednášky „QR kódy naplno“: úvodní kód, anatomie a ukázky. Kódy se kreslí jako inline SVG – přežijí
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

    window.QR_PREDNASKA_UI = { matice, svg, vykresli, koren };
})();
