/* ============================================================
   QR generátor – jádro bez DOM (window.QRGen / module.exports).
   - sestav(typ, data)   … text zakódovaný do QR (Wi-Fi, vCard, událost…)
   - rozeber(text)       … opačný směr: typ + čitelná pole (čtečka i popisek)
   - matice(text, volby) … moduly přes qrcode-generator (lib/qrcode/qrcode.js)
   - cesty(m, vzhled)    … tvary modulů a oček jako SVG cesty v jednotkách modulů
                            (plátno je kreslí přes Path2D, SVG export přímo)
   - rozvrh(…)           … rozměry štítku: tichá zóna, nadpis, popisek, rámeček
   - svg(…), pngDpi(…)   … export
   Tichá zóna: ISO/IEC 18004 vyžaduje kolem QR kódu světlý okraj aspoň 4 moduly.
   Popisek i nadpis leží až ZA tichou zónou, nikdy v ní.
   ============================================================ */
(function (koren) {
  'use strict';

  const LIB = typeof qrcode !== 'undefined' ? qrcode
    : (typeof require === 'function' ? require('../lib/qrcode/qrcode.js') : null);
  if (LIB) LIB.stringToBytes = LIB.stringToBytesFuncs['UTF-8'];

  const TICHA_NORMA = 4;
  const UROVNE = { L: 7, M: 15, Q: 25, H: 30 };          // % obnovitelných kódových slov
  // datová kódová slova podle verze 1–40 (ISO/IEC 18004, tab. 7) – pořadí L, M, Q, H
  const DATA_SLOVA = [
    [19, 16, 13, 9], [34, 28, 22, 16], [55, 44, 34, 26], [80, 64, 48, 36], [108, 86, 62, 46],
    [136, 108, 76, 60], [156, 124, 88, 66], [194, 154, 110, 86], [232, 182, 132, 100], [274, 216, 154, 122],
    [324, 254, 180, 140], [370, 290, 206, 158], [428, 334, 244, 180], [461, 365, 261, 197], [523, 415, 295, 223],
    [589, 453, 325, 253], [647, 507, 367, 283], [721, 563, 397, 313], [795, 627, 445, 341], [861, 669, 485, 385],
    [932, 714, 512, 406], [1006, 782, 568, 442], [1094, 860, 614, 464], [1174, 914, 664, 514], [1276, 1000, 718, 538],
    [1370, 1062, 754, 596], [1468, 1128, 808, 628], [1531, 1193, 871, 661], [1631, 1267, 911, 701], [1735, 1373, 985, 745],
    [1843, 1455, 1033, 793], [1955, 1541, 1115, 845], [2071, 1631, 1171, 901], [2191, 1725, 1231, 961], [2306, 1812, 1286, 986],
    [2434, 1914, 1354, 1054], [2566, 1992, 1426, 1096], [2702, 2102, 1502, 1142], [2812, 2216, 1582, 1222], [2956, 2334, 1666, 1276],
  ];
  const IDX = { L: 0, M: 1, Q: 2, H: 3 };

  // ---------- pomocné ----------
  const s = v => (v == null ? '' : String(v));
  const orez = v => s(v).trim();
  function utf8(text) {
    const b = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) {
        const d = text.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
      }
      if (c < 0x80) b.push(c);
      else if (c < 0x800) b.push(0xc0 | c >> 6, 0x80 | c & 63);
      else if (c < 0x10000) b.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
      else b.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return b;
  }

  // ---------- sestavení obsahu ----------
  // Wi-Fi (formát ZXing): \ ; , : " se escapují zpětným lomítkem
  const escWifi = v => s(v).replace(/([\\;,:"])/g, '\\$1');
  // vCard 3.0 / iCalendar: \ , ; a konce řádků
  const escV = v => s(v).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const telefon = v => orez(v).replace(/[^\d+*#]/g, '');

  function normalizujUrl(u) {
    u = orez(u);
    if (!u) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;          // má schéma (https:, mailto:, ftp:…)
    return 'https://' + u.replace(/^\/+/, '');
  }

  // 2026-12-15 + 18:30 → 20261215T183000 (místní „plovoucí“ čas, bez Z)
  function icsCas(datum, cas) {
    const d = orez(datum).replace(/-/g, '');
    if (!/^\d{8}$/.test(d)) return '';
    if (!orez(cas)) return d;
    const m = orez(cas).match(/^(\d{1,2}):(\d{2})/);
    if (!m) return d;
    return d + 'T' + m[1].padStart(2, '0') + m[2] + '00';
  }
  function dalsiDen(yyyymmdd) {
    const d = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8) + 1));
    return d.toISOString().slice(0, 10).replace(/-/g, '');
  }

  const SESTAVY = {
    text: d => s(d.text),
    url: d => normalizujUrl(d.url),
    wifi(d) {
      const t = d.sifrovani || 'WPA';
      let r = 'WIFI:T:' + (t === 'nopass' ? 'nopass' : t) + ';S:' + escWifi(d.ssid) + ';';
      if (t !== 'nopass' && s(d.heslo)) r += 'P:' + escWifi(d.heslo) + ';';
      if (d.skryta) r += 'H:true;';
      return r + ';';
    },
    vcard(d) {
      const r = ['BEGIN:VCARD', 'VERSION:3.0'];
      const jm = orez(d.jmeno), pr = orez(d.prijmeni), tit = orez(d.titul);
      r.push('N:' + [escV(pr), escV(jm), '', escV(tit), ''].join(';'));
      const fn = [tit, jm, pr].filter(Boolean).join(' ') || orez(d.firma);
      r.push('FN:' + escV(fn));
      if (orez(d.firma)) r.push('ORG:' + escV(orez(d.firma)));
      if (orez(d.funkce)) r.push('TITLE:' + escV(orez(d.funkce)));
      if (telefon(d.mobil)) r.push('TEL;TYPE=CELL:' + telefon(d.mobil));
      if (telefon(d.telefon)) r.push('TEL;TYPE=WORK,VOICE:' + telefon(d.telefon));
      if (orez(d.email)) r.push('EMAIL;TYPE=INTERNET:' + orez(d.email));
      if (orez(d.web)) r.push('URL:' + normalizujUrl(d.web));
      if (orez(d.ulice) || orez(d.mesto) || orez(d.psc) || orez(d.zeme))
        r.push('ADR;TYPE=WORK:;;' + [d.ulice, d.mesto, '', d.psc, d.zeme].map(x => escV(orez(x))).join(';'));
      if (orez(d.poznamka)) r.push('NOTE:' + escV(orez(d.poznamka)));
      r.push('END:VCARD');
      return r.join('\r\n');
    },
    email(d) {
      const q = [];
      if (orez(d.predmet)) q.push('subject=' + encodeURIComponent(orez(d.predmet)));
      if (s(d.zprava).trim()) q.push('body=' + encodeURIComponent(s(d.zprava)));
      return 'mailto:' + orez(d.adresa) + (q.length ? '?' + q.join('&') : '');
    },
    sms: d => 'SMSTO:' + telefon(d.cislo) + ':' + s(d.zprava),
    tel: d => 'tel:' + telefon(d.cislo),
    geo(d) {
      const lat = cislo(d.lat), lon = cislo(d.lon);
      if (!isFinite(lat) || !isFinite(lon)) return '';
      const la = +lat.toFixed(6), lo = +lon.toFixed(6);
      if (d.format === 'mapy') return 'https://mapy.com/fnc/v1/showmap?center=' + lo + ',' + la + '&zoom=16&marker=true';
      if (d.format === 'google') return 'https://www.google.com/maps/search/?api=1&query=' + la + ',' + lo;
      return 'geo:' + la + ',' + lo + (orez(d.nazev) ? '?q=' + la + ',' + lo + '(' + encodeURIComponent(orez(d.nazev)) + ')' : '');
    },
    udalost(d) {
      const r = ['BEGIN:VEVENT', 'SUMMARY:' + escV(orez(d.nazev))];
      const celodenni = !!d.celodenni;
      const od = icsCas(d.odDatum, celodenni ? '' : d.odCas);
      let doo = icsCas(d.doDatum || d.odDatum, celodenni ? '' : (d.doCas || d.odCas));
      if (od) {
        if (celodenni) {
          if (!doo || doo <= od) doo = od; doo = dalsiDen(doo);     // DTEND u celodenní je exkluzivní
          r.push('DTSTART;VALUE=DATE:' + od, 'DTEND;VALUE=DATE:' + doo);
        } else {
          r.push('DTSTART:' + od);
          if (doo && doo > od) r.push('DTEND:' + doo);
        }
      }
      if (orez(d.misto)) r.push('LOCATION:' + escV(orez(d.misto)));
      if (orez(d.popis)) r.push('DESCRIPTION:' + escV(orez(d.popis)));
      r.push('END:VEVENT');
      return r.join('\r\n');
    },
  };
  function cislo(v) {
    if (typeof v === 'number') return v;
    const t = orez(v).replace(',', '.');
    return t === '' ? NaN : Number(t);
  }
  function sestav(typ, data) {
    const f = SESTAVY[typ];
    if (!f) throw new Error('neznámý typ ' + typ);
    return f(data || {});
  }

  // Kontrola vstupu – vrátí seznam chyb (prázdný = v pořádku)
  function zkontroluj(typ, d) {
    d = d || {};
    const ch = [];
    if (typ === 'text' && !s(d.text)) ch.push('Zadejte text.');
    if (typ === 'url') {
      if (!orez(d.url)) ch.push('Zadejte odkaz.');
      else if (/\s/.test(orez(d.url))) ch.push('Odkaz nesmí obsahovat mezery.');
    }
    if (typ === 'wifi' && !orez(d.ssid)) ch.push('Zadejte název sítě (SSID).');
    if (typ === 'wifi' && d.sifrovani === 'WEP' && s(d.heslo) && ![5, 13, 10, 26].includes(s(d.heslo).length))
      ch.push('Heslo WEP mívá 5 nebo 13 znaků (případně 10/26 hex).');
    if (typ === 'wifi' && (d.sifrovani || 'WPA') === 'WPA' && s(d.heslo) && (s(d.heslo).length < 8 || s(d.heslo).length > 63))
      ch.push('Heslo WPA musí mít 8–63 znaků.');
    if (typ === 'vcard' && !orez(d.jmeno) && !orez(d.prijmeni) && !orez(d.firma)) ch.push('Vyplňte jméno nebo firmu.');
    if (typ === 'email') {
      if (!orez(d.adresa)) ch.push('Zadejte e-mailovou adresu.');
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orez(d.adresa))) ch.push('E-mailová adresa nevypadá správně.');
    }
    if ((typ === 'sms' || typ === 'tel') && telefon(d.cislo).replace(/\D/g, '').length < 3) ch.push('Zadejte telefonní číslo.');
    if (typ === 'geo') {
      const la = cislo(d.lat), lo = cislo(d.lon);
      if (!isFinite(la) || la < -90 || la > 90) ch.push('Zeměpisná šířka musí být mezi −90 a 90.');
      if (!isFinite(lo) || lo < -180 || lo > 180) ch.push('Zeměpisná délka musí být mezi −180 a 180.');
    }
    if (typ === 'udalost') {
      if (!orez(d.nazev)) ch.push('Zadejte název události.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(orez(d.odDatum))) ch.push('Zadejte datum začátku.');
    }
    return ch;
  }

  // ---------- rozbor přečteného / zadaného textu ----------
  function odescapuj(v) {           // vCard/iCal
    return s(v).replace(/\\n/gi, '\n').replace(/\\([,;:\\])/g, '$1');
  }
  function rozdelEsc(v, oddelovac) { // rozdělí podle ; nebo : se zpětným lomítkem jako escape
    const out = []; let cur = '';
    for (let i = 0; i < v.length; i++) {
      const c = v[i];
      if (c === '\\' && i + 1 < v.length) { cur += v[++i]; continue; }
      if (c === oddelovac) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur);
    return out;
  }
  // řádky vCard/iCal: rozbalit pokračovací řádky (začínají mezerou)
  function radkyV(text) {
    const r = s(text).replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    return r.map(l => {
      const i = l.indexOf(':');
      if (i < 0) return null;
      const hlava = l.slice(0, i).split(';');
      return { jmeno: hlava[0].toUpperCase(), param: hlava.slice(1).join(';').toUpperCase(), hodnota: l.slice(i + 1) };
    }).filter(Boolean);
  }
  function icsNaText(v) {
    const m = s(v).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
    if (!m) return s(v);
    return +m[3] + '. ' + +m[2] + '. ' + m[1] + (m[4] ? ' ' + +m[4] + ':' + m[5] + (m[7] ? ' UTC' : '') : '');
  }
  function dekodujUri(v) { try { return decodeURIComponent(s(v).replace(/\+/g, ' ')); } catch { return s(v); } }

  function rozeber(text) {
    const t = s(text);
    const tt = t.trim();
    const R = (typ, nazev, pole, extra) => Object.assign({ typ, nazev, pole: pole.filter(p => p[1] !== '' && p[1] != null) }, extra || {});
    if (/^WIFI:/i.test(tt)) {
      const telo = tt.slice(5);
      const casti = rozdelEsc(telo, ';');
      const o = {};
      casti.forEach(c => { const i = c.indexOf(':'); if (i > 0) o[c.slice(0, i).toUpperCase()] = c.slice(i + 1); });
      // rozdelEsc už escapy odstranil; klíče v hodnotách s „:“ vyřeší indexOf (jen první dvojtečka)
      const sif = (o.T || '').toUpperCase();
      return R('wifi', 'Wi-Fi', [
        ['Síť', o.S || ''], ['Heslo', o.P || ''],
        ['Zabezpečení', sif === 'NOPASS' || sif === '' ? (o.P ? 'WPA' : 'bez hesla') : sif],
        ['Skrytá síť', /^true$/i.test(o.H || '') ? 'ano' : ''],
      ], { data: { ssid: o.S || '', heslo: o.P || '', sifrovani: sif === 'NOPASS' || (!sif && !o.P) ? 'nopass' : (sif === 'WEP' ? 'WEP' : 'WPA'), skryta: /^true$/i.test(o.H || '') } });
    }
    if (/^BEGIN:VCARD/i.test(tt)) {
      const r = radkyV(tt), d = {}, pole = [];
      const tel = [], mail = [];
      for (const l of r) {
        const h = odescapuj(l.hodnota);
        if (l.jmeno === 'FN') d.fn = h;
        else if (l.jmeno === 'N') { const p = rozdelEsc(l.hodnota, ';').map(odescapuj); d.prijmeni = p[0] || ''; d.jmeno = p[1] || ''; d.titul = p[3] || ''; }
        else if (l.jmeno === 'ORG') d.firma = rozdelEsc(l.hodnota, ';').map(odescapuj).filter(Boolean).join(', ');
        else if (l.jmeno === 'TITLE') d.funkce = h;
        else if (l.jmeno === 'TEL') { tel.push(h); if (/CELL/.test(l.param) && !d.mobil) d.mobil = h; else if (!d.telefon) d.telefon = h; }
        else if (l.jmeno === 'EMAIL') { mail.push(h); if (!d.email) d.email = h; }
        else if (l.jmeno === 'URL') d.web = h;
        else if (l.jmeno === 'ADR') {
          const p = rozdelEsc(l.hodnota, ';').map(odescapuj);
          d.ulice = p[2] || ''; d.mesto = p[3] || ''; d.psc = p[5] || ''; d.zeme = p[6] || '';
          d.adresa = [p[2], [p[5], p[3]].filter(Boolean).join(' '), p[6]].filter(Boolean).join(', ');
        } else if (l.jmeno === 'NOTE') d.poznamka = h;
      }
      const jmeno = d.fn || [d.titul, d.jmeno, d.prijmeni].filter(Boolean).join(' ');
      pole.push(['Jméno', jmeno], ['Firma', d.firma || ''], ['Funkce', d.funkce || '']);
      tel.forEach(x => pole.push(['Telefon', x]));
      mail.forEach(x => pole.push(['E-mail', x]));
      pole.push(['Web', d.web || ''], ['Adresa', d.adresa || ''], ['Poznámka', d.poznamka || '']);
      return R('vcard', 'Kontakt', pole, { data: d });
    }
    if (/^MECARD:/i.test(tt)) {
      const casti = rozdelEsc(tt.slice(7), ';'), pole = [], d = {};
      casti.forEach(c => {
        const i = c.indexOf(':'); if (i < 0) return;
        const k = c.slice(0, i).toUpperCase(), v = c.slice(i + 1);
        if (k === 'N') { const p = v.split(','); d.prijmeni = p[0] || ''; d.jmeno = p[1] || ''; pole.push(['Jméno', [p[1], p[0]].filter(Boolean).join(' ')]); }
        if (k === 'TEL') { pole.push(['Telefon', v]); if (!d.mobil) d.mobil = v; }
        if (k === 'EMAIL') { pole.push(['E-mail', v]); d.email = v; }
        if (k === 'URL') { pole.push(['Web', v]); d.web = v; }
        if (k === 'ADR') { pole.push(['Adresa', v]); d.ulice = v; }
        if (k === 'NOTE') { pole.push(['Poznámka', v]); d.poznamka = v; }
        if (k === 'ORG') { pole.push(['Firma', v]); d.firma = v; }
      });
      return R('vcard', 'Kontakt', pole, { data: d });
    }
    if (/^BEGIN:(VEVENT|VCALENDAR)/i.test(tt)) {
      const r = radkyV(tt), d = {};
      let uvnitr = false;
      for (const l of r) {
        if (l.jmeno === 'BEGIN' && /VEVENT/i.test(l.hodnota)) uvnitr = true;
        if (!uvnitr && /^BEGIN:VCALENDAR/i.test(tt)) continue;
        if (l.jmeno === 'END' && /VEVENT/i.test(l.hodnota)) break;
        if (l.jmeno === 'SUMMARY') d.nazev = odescapuj(l.hodnota);
        if (l.jmeno === 'DTSTART') { d.od = l.hodnota; d.celodenni = /VALUE=DATE(?!-)/.test(l.param) || /^\d{8}$/.test(l.hodnota); }
        if (l.jmeno === 'DTEND') d.do = l.hodnota;
        if (l.jmeno === 'LOCATION') d.misto = odescapuj(l.hodnota);
        if (l.jmeno === 'DESCRIPTION') d.popis = odescapuj(l.hodnota);
      }
      const rozbal = v => {
        const m = s(v).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
        return m ? { datum: m[1] + '-' + m[2] + '-' + m[3], cas: m[4] ? m[4] + ':' + m[5] : '' } : { datum: '', cas: '' };
      };
      const o = rozbal(d.od);
      let dd = rozbal(d.do);
      if (d.celodenni && dd.datum) {   // DTEND celodenní je exkluzivní → poslední den = o den dřív
        const x = new Date(dd.datum + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1);
        dd = { datum: x.toISOString().slice(0, 10), cas: '' };
      }
      let doText = d.do ? icsNaText(d.do) : '';
      if (d.celodenni && dd.datum) doText = dd.datum === o.datum ? '' : icsNaText(dd.datum.replace(/-/g, ''));
      return R('udalost', 'Událost', [
        ['Název', d.nazev || ''], ['Začátek', d.od ? icsNaText(d.od) : ''], ['Konec', doText],
        ['Místo', d.misto || ''], ['Popis', d.popis || ''],
      ], { data: { nazev: d.nazev || '', odDatum: o.datum, odCas: o.cas, doDatum: dd.datum, doCas: dd.cas, celodenni: !!d.celodenni, misto: d.misto || '', popis: d.popis || '' } });
    }
    let m;
    if ((m = tt.match(/^mailto:([^?]*)(?:\?(.*))?$/i))) {
      const q = {};
      (m[2] || '').split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) q[p.slice(0, i).toLowerCase()] = dekodujUri(p.slice(i + 1)); });
      const adresa = dekodujUri(m[1]);
      return R('email', 'E-mail', [['Komu', adresa], ['Předmět', q.subject || ''], ['Zpráva', q.body || '']],
        { data: { adresa, predmet: q.subject || '', zprava: q.body || '' } });
    }
    if ((m = tt.match(/^MATMSG:(.*)$/i))) {
      const o = {};
      rozdelEsc(m[1], ';').forEach(c => { const i = c.indexOf(':'); if (i > 0) o[c.slice(0, i).toUpperCase()] = c.slice(i + 1); });
      return R('email', 'E-mail', [['Komu', o.TO || ''], ['Předmět', o.SUB || ''], ['Zpráva', o.BODY || '']],
        { data: { adresa: o.TO || '', predmet: o.SUB || '', zprava: o.BODY || '' } });
    }
    if ((m = tt.match(/^SMSTO:([^:]*):?([\s\S]*)$/i)) || (m = tt.match(/^sms:([^?]*)(?:\?body=([\s\S]*))?$/i))) {
      const zprava = /^sms:/i.test(tt) ? dekodujUri(m[2] || '') : (m[2] || '');
      return R('sms', 'SMS', [['Číslo', m[1]], ['Zpráva', zprava]], { data: { cislo: m[1], zprava } });
    }
    if ((m = tt.match(/^tel:(.+)$/i))) return R('tel', 'Telefon', [['Číslo', m[1]]], { data: { cislo: m[1] } });
    if ((m = tt.match(/^geo:(-?[\d.]+),(-?[\d.]+)(?:,[-\d.]+)?(?:\?(.*))?$/i))) {
      let nazev = '';
      const q = (m[3] || '').match(/q=[^(]*\(([^)]*)\)/);
      if (q) nazev = dekodujUri(q[1]);
      return R('geo', 'Poloha', [['Šířka', m[1]], ['Délka', m[2]], ['Název', nazev]],
        { data: { lat: m[1], lon: m[2], nazev, format: 'geo' }, odkaz: 'https://www.openstreetmap.org/?mlat=' + m[1] + '&mlon=' + m[2] + '#map=16/' + m[1] + '/' + m[2] });
    }
    if (/^SPD\*/i.test(tt)) {
      const o = {};
      tt.split('*').slice(2).forEach(c => { const i = c.indexOf(':'); if (i > 0) o[c.slice(0, i).toUpperCase()] = c.slice(i + 1); });
      return R('platba', 'QR platba', [['Účet (IBAN)', (o.ACC || '').split('+')[0]], ['Částka', o.AM ? o.AM + ' ' + (o.CC || 'CZK') : ''],
        ['Variabilní symbol', o['X-VS'] || ''], ['Zpráva', o.MSG || ''], ['Příjemce', o.RN || '']]);
    }
    if (/^https?:\/\/\S+$/i.test(tt)) {
      let host = '';
      try { host = new URL(tt).hostname; } catch { /* nevadí */ }
      return R('url', 'Odkaz', [['Adresa', tt], ['Doména', host]], { data: { url: tt }, odkaz: tt, varovani: varovaniUrl(tt) });
    }
    return R('text', 'Text', [['Text', t]], { data: { text: t } });
  }

  // Na co upozornit u odkazu ze skenovaného kódu (podvodné QR kódy na parkovacích automatech ap.)
  const ZKRACOVACE = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'buff.ly', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'qrco.de', 'tiny.cc', 'rb.gy', 's.id'];
  function varovaniUrl(u) {
    const v = [];
    let url;
    try { url = new URL(u); } catch { return ['Odkaz nelze rozebrat – neotevírejte ho.']; }
    if (url.protocol === 'http:') v.push('Nešifrované spojení (http) – nezadávejte tam hesla ani platební údaje.');
    if (/(^|\.)xn--/.test(url.hostname)) v.push('Doména obsahuje mezinárodní znaky (punycode) – může napodobovat známou adresu.');
    if (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) v.push('Místo domény je jen IP adresa.');
    if (ZKRACOVACE.includes(url.hostname.replace(/^www\./, ''))) v.push('Zkrácený odkaz – skutečný cíl není vidět.');
    if (url.username || url.password) v.push('Odkaz obsahuje přihlašovací údaje nebo zavádějící „@“.');
    return v;
  }

  // Čitelné shrnutí pro popisek pod kódem
  function shrnuti(text, volby) {
    volby = volby || {};
    const r = rozeber(text);
    const L = volby.t || (x => x);
    const p = k => (r.pole.find(x => x[0] === k) || [])[1] || '';
    switch (r.typ) {
      case 'url': return p('Adresa').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
      case 'wifi': {
        const radky = ['Wi-Fi: ' + p('Síť')];
        if (p('Heslo') && volby.heslo !== false) radky.push(L('Heslo') + ': ' + p('Heslo'));
        return radky.join('\n');
      }
      case 'vcard': return [p('Jméno'), p('Firma'), p('Telefon'), p('E-mail')].filter(Boolean).join('\n');
      case 'email': return p('Komu') + (p('Předmět') ? '\n' + p('Předmět') : '');
      case 'sms': return 'SMS: ' + p('Číslo');
      case 'tel': return p('Číslo');
      case 'geo': return (p('Název') ? p('Název') + '\n' : '') + p('Šířka') + ', ' + p('Délka');
      case 'udalost': return [p('Název'), p('Začátek'), p('Místo')].filter(Boolean).join('\n');
      case 'platba': return [p('Částka'), p('Příjemce')].filter(Boolean).join('\n');
      default: return text;
    }
  }

  // ---------- kódování a kapacita ----------
  const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  function rezim(text) {
    if (/^\d+$/.test(text)) return 'Numeric';
    if (text.length && [...text].every(c => ALNUM.includes(c))) return 'Alphanumeric';
    return 'Byte';
  }
  function bityDat(text, rez, verze) {
    const pasmo = verze <= 9 ? 0 : verze <= 26 ? 1 : 2;
    const delka = { Numeric: [10, 12, 14], Alphanumeric: [9, 11, 13], Byte: [8, 16, 16] }[rez][pasmo];
    let data;
    if (rez === 'Numeric') { const n = text.length; data = Math.floor(n / 3) * 10 + [0, 4, 7][n % 3]; }
    else if (rez === 'Alphanumeric') { const n = text.length; data = Math.floor(n / 2) * 11 + (n % 2) * 6; }
    else data = utf8(text).length * 8;
    return 4 + delka + data;
  }
  const kapacitaBitu = (verze, ec) => DATA_SLOVA[verze - 1][IDX[ec]] * 8;
  function nejmensiVerze(text, ec, rez) {
    rez = rez || rezim(text);
    for (let v = 1; v <= 40; v++) if (bityDat(text, rez, v) <= kapacitaBitu(v, ec)) return v;
    return 0;
  }
  // nejvíc znaků daného typu, které se vejdou do verze (pro nápovědu „vejde se ještě…“)
  function maxBajtu(verze, ec) {
    const pasmo = verze <= 9 ? 8 : 16;
    return Math.floor((kapacitaBitu(verze, ec) - 4 - pasmo) / 8);
  }

  // matice: { n, verze, ec, rezim, bity, kapacita, tmavy(r,c), pole: Uint8Array }
  function matice(text, volby) {
    volby = volby || {};
    const ec = UROVNE[volby.ec] ? volby.ec : 'M';
    text = s(text);
    if (!text) throw new Error('Prázdný obsah');
    const rez = volby.rezim || rezim(text);
    const potreba = nejmensiVerze(text, ec, rez);
    if (!potreba) {
      const e = new Error('Příliš mnoho dat'); e.kod = 'kapacita'; e.bity = bityDat(text, rez, 40); e.max = kapacitaBitu(40, ec); throw e;
    }
    const verze = Math.max(potreba, Math.min(40, volby.verzeMin | 0) || 1);
    if (!LIB) throw new Error('Chybí knihovna qrcode');
    const q = LIB(verze, ec);
    q.addData(text, rez);
    q.make();
    const n = q.getModuleCount();
    const pole = new Uint8Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) pole[r * n + c] = q.isDark(r, c) ? 1 : 0;
    const bity = bityDat(text, rez, verze);
    return {
      n, verze, ec, rezim: rez, bity, kapacita: kapacitaBitu(verze, ec), bajty: rez === 'Byte' ? utf8(text).length : text.length,
      pole, tmavy: (r, c) => r >= 0 && c >= 0 && r < n && c < n && pole[r * n + c] === 1,
    };
  }

  // je modul součástí vyhledávacího obrazce (oka) 7×7?
  function jeOko(n, r, c) {
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }

  // obdélník modulů pod logem (vycentrovaný, lichý rozměr = souměrný), podil = podíl šířky kódu
  function plochaLoga(n, podil, okraj) {
    if (!(podil > 0)) return null;
    let w = Math.round(n * podil);
    if (w % 2 !== n % 2) w++;
    w = Math.min(w + 2 * (okraj | 0), n - 16);         // nikdy nezasáhnout oka a časovací pruhy
    if (w < 1) return null;
    const x = (n - w) / 2;
    return { x, y: x, w, h: w };
  }
  // podíl zakrytých modulů datové oblasti – hrubý odhad pro varování
  function podilZakryti(m, plocha) {
    if (!plocha) return 0;
    let funkcni = 3 * 64;                                  // oka s oddělovači
    funkcni += 2 * (m.n - 16);                             // časovací pruhy
    if (m.verze > 1) { const k = Math.floor(m.verze / 7) + 2; funkcni += 25 * (k * k - 3); }
    funkcni += 31 + (m.verze >= 7 ? 36 : 0);               // formát + verze
    return (plocha.w * plocha.h) / (m.n * m.n - funkcni);
  }
  // kolik zakrytí snese úroveň korekce (s rezervou na poškození a horší tisk)
  const BEZPECNE_ZAKRYTI = { L: 0.03, M: 0.07, Q: 0.12, H: 0.16 };

  // ---------- tvary (SVG cesty v jednotkách modulů, počátek = levý horní roh kódu) ----------
  const f = x => +x.toFixed(3);
  function obdelnik(x, y, w, h) { return 'M' + f(x) + ' ' + f(y) + 'h' + f(w) + 'v' + f(h) + 'h' + f(-w) + 'z'; }
  function kruh(cx, cy, r) {
    return 'M' + f(cx - r) + ' ' + f(cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0z';
  }
  // obdélník se zaoblením rohů tl, tr, br, bl (po směru hodinových ručiček); ccw = opačný směr (díra)
  function zaobleny(x, y, w, h, tl, tr, br, bl, ccw) {
    if (!ccw) {
      let d = 'M' + f(x + tl) + ' ' + f(y) + 'H' + f(x + w - tr);
      if (tr) d += 'A' + f(tr) + ' ' + f(tr) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + tr);
      d += 'V' + f(y + h - br);
      if (br) d += 'A' + f(br) + ' ' + f(br) + ' 0 0 1 ' + f(x + w - br) + ' ' + f(y + h);
      d += 'H' + f(x + bl);
      if (bl) d += 'A' + f(bl) + ' ' + f(bl) + ' 0 0 1 ' + f(x) + ' ' + f(y + h - bl);
      d += 'V' + f(y + tl);
      if (tl) d += 'A' + f(tl) + ' ' + f(tl) + ' 0 0 1 ' + f(x + tl) + ' ' + f(y);
      return d + 'z';
    }
    let d = 'M' + f(x + tl) + ' ' + f(y);
    if (tl) d += 'A' + f(tl) + ' ' + f(tl) + ' 0 0 0 ' + f(x) + ' ' + f(y + tl);
    d += 'V' + f(y + h - bl);
    if (bl) d += 'A' + f(bl) + ' ' + f(bl) + ' 0 0 0 ' + f(x + bl) + ' ' + f(y + h);
    d += 'H' + f(x + w - br);
    if (br) d += 'A' + f(br) + ' ' + f(br) + ' 0 0 0 ' + f(x + w) + ' ' + f(y + h - br);
    d += 'V' + f(y + tr);
    if (tr) d += 'A' + f(tr) + ' ' + f(tr) + ' 0 0 0 ' + f(x + w - tr) + ' ' + f(y);
    return d + 'H' + f(x + tl) + 'z';
  }

  // Oko (vyhledávací obrazec) v bodě x,y: vnější rámeček 7×7 s dírou 5×5 a střed 3×3.
  // Díra jde proti směru → stačí výplň nonzero (plátno i SVG i bez fill-rule).
  function oko(x, y, tvar) {
    if (tvar === 'kruh') {
      const cx = x + 3.5, cy = y + 3.5;
      const ram = kruh(cx, cy, 3.5) + 'M' + f(cx - 2.5) + ' ' + f(cy) + 'a2.5 2.5 0 1 1 5 0a2.5 2.5 0 1 1 -5 0z';
      return { ram, stred: kruh(cx, cy, 1.5) };
    }
    if (tvar === 'zaobleny') {
      return {
        ram: zaobleny(x, y, 7, 7, 2, 2, 2, 2) + zaobleny(x + 1, y + 1, 5, 5, 1.2, 1.2, 1.2, 1.2, true),
        stred: zaobleny(x + 2, y + 2, 3, 3, 0.9, 0.9, 0.9, 0.9),
      };
    }
    if (tvar === 'list') {          // „lístek“: dva protilehlé rohy zaoblené
      return {
        ram: zaobleny(x, y, 7, 7, 2.6, 0, 2.6, 0) + zaobleny(x + 1, y + 1, 5, 5, 1.7, 0, 1.7, 0, true),
        stred: zaobleny(x + 2, y + 2, 3, 3, 1.1, 0, 1.1, 0),
      };
    }
    return {
      ram: obdelnik(x, y, 7, 7) + 'M' + (x + 1) + ' ' + (y + 1) + 'v5h5v-5z',
      stred: obdelnik(x + 2, y + 2, 3, 3),
    };
  }

  // cesty: { moduly, oka, stredy } – SVG „d“ v jednotkách modulů
  function cesty(m, vzhled) {
    vzhled = vzhled || {};
    const n = m.n, tvar = vzhled.moduly || 'ctverec';
    const plocha = vzhled.uvolnit ? vzhled.plocha : null;
    const vynech = (r, c) => jeOko(n, r, c) ||
      (plocha && c >= plocha.x && c < plocha.x + plocha.w && r >= plocha.y && r < plocha.y + plocha.h);
    const tm = (r, c) => m.tmavy(r, c) && !vynech(r, c);
    const casti = [];
    if (tvar === 'ctverec') {
      // sloučit vodorovné běhy – menší SVG
      for (let r = 0; r < n; r++) {
        let c = 0;
        while (c < n) {
          if (!tm(r, c)) { c++; continue; }
          const z = c; while (c < n && tm(r, c)) c++;
          casti.push('M' + z + ' ' + r + 'h' + (c - z) + 'v1h' + (z - c) + 'z');
        }
      }
    } else if (tvar === 'tecky' || tvar === 'mensi') {
      const rr = tvar === 'tecky' ? 0.45 : 0.36;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!tm(r, c)) continue;
        casti.push(tvar === 'tecky' ? kruh(c + 0.5, r + 0.5, rr) : obdelnik(c + 0.5 - rr, r + 0.5 - rr, 2 * rr, 2 * rr));
      }
    } else if (tvar === 'zaobleny' || tvar === 'kapky') {
      // zaoblit jen roh, u kterého nesousedí žádný tmavý modul (plynulé „tekuté“ tvary)
      const R = 0.5;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!tm(r, c)) continue;
        const nah = tm(r - 1, c), dol = tm(r + 1, c), lev = tm(r, c - 1), pra = tm(r, c + 1);
        let tl = !nah && !lev ? R : 0, tr = !nah && !pra ? R : 0, br = !dol && !pra ? R : 0, bl = !dol && !lev ? R : 0;
        if (tvar === 'kapky') { tr = 0; bl = 0; if (!nah && !lev) tl = R; if (!dol && !pra) br = R; }
        casti.push(tl || tr || br || bl ? zaobleny(c, r, 1, 1, tl, tr, br, bl) : obdelnik(c, r, 1, 1));
      }
    } else if (tvar === 'svisle') {   // svislé pruhy se zakulacenými konci
      for (let c = 0; c < n; c++) {
        let r = 0;
        while (r < n) {
          if (!tm(r, c)) { r++; continue; }
          const z = r; while (r < n && tm(r, c)) r++;
          casti.push(zaobleny(c + 0.08, z + 0.08, 0.84, r - z - 0.16, 0.42, 0.42, 0.42, 0.42));
        }
      }
    }
    const tvarOka = vzhled.oka || 'ctverec';
    const pozice = [[0, 0], [n - 7, 0], [0, n - 7]];
    const oka = pozice.map(([x, y]) => oko(x, y, tvarOka));
    return { moduly: casti.join(''), oka: oka.map(o => o.ram).join(''), stredy: oka.map(o => o.stred).join('') };
  }

  // ---------- zalomení textu (měření dodá volající: plátno nebo odhad) ----------
  function zalom(text, sirka, meraj, maxRadku) {
    const vystup = [];
    const odstavce = s(text).replace(/\r\n?/g, '\n').split('\n');
    for (const odst of odstavce) {
      if (odst === '') { vystup.push(''); continue; }
      const slova = odst.split(/(\s+)/).filter(x => x !== '');
      let radek = '';
      for (const slovo of slova) {
        const zkus = radek + slovo;
        if (meraj(zkus.trimEnd()) <= sirka) { radek = zkus; continue; }
        if (radek.trim()) { vystup.push(radek.trimEnd()); radek = ''; }
        if (/^\s+$/.test(slovo)) continue;
        // příliš dlouhé slovo (URL) – lámat po znacích, nejraději za / . ? & - _ =
        let zbytek = slovo;
        while (meraj(zbytek) > sirka) {
          let k = 1;
          while (k < zbytek.length && meraj(zbytek.slice(0, k + 1)) <= sirka) k++;
          const mekke = Math.max(...['/', '.', '?', '&', '-', '_', '=', '@'].map(z => zbytek.lastIndexOf(z, k - 1)));
          if (mekke >= Math.floor(k * 0.5)) k = mekke + 1;
          vystup.push(zbytek.slice(0, k));
          zbytek = zbytek.slice(k);
        }
        radek = zbytek;
      }
      vystup.push(radek.trimEnd());
    }
    while (vystup.length > 1 && vystup[vystup.length - 1] === '') vystup.pop();
    if (maxRadku > 0 && vystup.length > maxRadku) {
      const r = vystup.slice(0, maxRadku);
      let posl = r[maxRadku - 1] + '…';
      while (posl.length > 1 && meraj(posl) > sirka) posl = posl.slice(0, -2) + '…';
      r[maxRadku - 1] = posl;
      r.zkraceno = true;
      return r;
    }
    return vystup;
  }

  // ---------- rozvrh štítku (vše v jednotkách modulů) ----------
  // vstup: n, ticha, nadpis {radky, vel}, popisek {radky, vel}, ramecek {typ, sila, odsazeni}
  // výstup: sirka, vyska, kod {x,y,w}, ticha {x,y,w,h}, nadpis[ {text,x,y} ], popisek[…], ramecek {…}
  function rozvrh(o) {
    const n = o.n, q = Math.max(0, o.ticha == null ? TICHA_NORMA : +o.ticha);
    const ram = o.ramecek && o.ramecek.typ && o.ramecek.typ !== 'zadny' ? o.ramecek : null;
    const sila = ram ? Math.max(0.2, +ram.sila || 0.6) : 0;
    const odsaz = ram ? sila + (ram.odsazeni == null ? 0.5 : +ram.odsazeni) : 0;   // od vnější hrany po tichou zónu
    const radkovani = 1.25;
    const blok = (b) => (b && b.radky && b.radky.length ? b.radky.length * b.vel * radkovani : 0);
    const hN = blok(o.nadpis), hP = blok(o.popisek);
    // mezera mezi textem a kódem: text leží až za tichou zónou; když je zóna menší než 1 modul, přidat aspoň 1
    const mezN = hN ? Math.max(0, 1 - q) : 0, mezP = hP ? Math.max(0, 1 - q) : 0;
    const okrajText = (o.nadpis && o.nadpis.vel || o.popisek && o.popisek.vel || 2) * 0.35;
    const sirka = n + 2 * q + 2 * odsaz;
    let y = odsaz;
    const nadpis = [];
    if (hN) {
      y += okrajText;
      o.nadpis.radky.forEach((t, i) => nadpis.push({ text: t, x: sirka / 2, y: y + (i + 0.5) * o.nadpis.vel * radkovani }));
      y += hN + mezN;
    }
    const ticha = { x: odsaz, y, w: n + 2 * q, h: n + 2 * q };
    const kod = { x: odsaz + q, y: y + q, w: n };
    y += n + 2 * q;
    const popisek = [];
    if (hP) {
      y += mezP;
      o.popisek.radky.forEach((t, i) => popisek.push({ text: t, x: sirka / 2, y: y + (i + 0.5) * o.popisek.vel * radkovani }));
      y += hP + okrajText;
    }
    const vyska = y + odsaz;
    return {
      sirka, vyska, kod, ticha, nadpis, popisek, radkovani,
      velNadpis: hN ? o.nadpis.vel : 0, velPopisek: hP ? o.popisek.vel : 0,
      ramecek: ram ? { x: sila / 2, y: sila / 2, w: sirka - sila, h: vyska - sila, sila, r: ram.typ === 'zaobleny' ? Math.min(3, n * 0.08) + sila : 0 } : null,
    };
  }

  // ---------- SVG ----------
  const escXml = v => s(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // r = rozvrh, c = cesty, v = vzhled {barva, barvaOka, pozadi, pruhledne, pismo, tucny, barvaTextu}, rozm = {mm} nebo {px}
  function svg(r, c, v, rozm, logo) {
    v = v || {};
    const W = f(r.sirka), H = f(r.vyska);
    let wh = '';
    if (rozm && rozm.mm) {
      const k = rozm.mm / r.kod.w;             // mm na modul (rozm.mm = šířka samotného kódu)
      wh = ' width="' + f(r.sirka * k) + 'mm" height="' + f(r.vyska * k) + 'mm"';
    } else if (rozm && rozm.px) {
      const k = rozm.px / r.sirka;
      wh = ' width="' + Math.round(r.sirka * k) + '" height="' + Math.round(r.vyska * k) + '"';
    }
    const fg = v.barva || '#000000', oc = v.barvaOka || fg, bg = v.pozadi || '#ffffff', tx = v.barvaTextu || fg;
    const o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + W + ' ' + H + '"' + wh + '>');
    if (v.titulek) o.push('<title>' + escXml(v.titulek) + '</title>');
    const zaobl = r.ramecek && r.ramecek.r ? ' rx="' + f(r.ramecek.r + r.ramecek.sila / 2) + '"' : '';
    if (!v.pruhledne) o.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"' + zaobl + '/>');
    if (r.ramecek) {
      const k = r.ramecek;
      o.push('<rect x="' + f(k.x) + '" y="' + f(k.y) + '" width="' + f(k.w) + '" height="' + f(k.h) + '"' + (k.r ? ' rx="' + f(k.r) + '"' : '') +
        ' fill="none" stroke="' + (v.barvaRamecku || fg) + '" stroke-width="' + f(k.sila) + '"/>');
    }
    const ostre = (v.moduly || 'ctverec') === 'ctverec' ? ' shape-rendering="crispEdges"' : '';
    o.push('<g transform="translate(' + f(r.kod.x) + ' ' + f(r.kod.y) + ')">');
    if (c.moduly) o.push('<path d="' + c.moduly + '" fill="' + fg + '"' + ostre + '/>');
    o.push('<path d="' + c.oka + '" fill="' + oc + '"' + ((v.oka || 'ctverec') === 'ctverec' ? ' shape-rendering="crispEdges"' : '') + '/>');
    o.push('<path d="' + c.stredy + '" fill="' + oc + '"/>');
    if (logo && logo.href) {
      const p = logo.plocha;
      if (logo.podklad) o.push('<rect x="' + f(p.x) + '" y="' + f(p.y) + '" width="' + f(p.w) + '" height="' + f(p.h) + '" rx="' + f(p.w * 0.12) + '" fill="' + (v.pruhledne ? '#ffffff' : bg) + '"/>');
      const inset = logo.podklad ? p.w * 0.08 : 0;
      o.push('<image x="' + f(p.x + inset) + '" y="' + f(p.y + inset) + '" width="' + f(p.w - 2 * inset) + '" height="' + f(p.h - 2 * inset) +
        '" preserveAspectRatio="xMidYMid meet" href="' + logo.href + '" xlink:href="' + logo.href + '"/>');
    }
    o.push('</g>');
    const pismo = v.pismo || 'Arial, Helvetica, sans-serif';
    const texty = (pole, vel, tucny) => pole.map(t => '<text x="' + f(t.x) + '" y="' + f(t.y) + '" font-size="' + f(vel) + '"' +
      (tucny ? ' font-weight="bold"' : '') + ' text-anchor="middle" dominant-baseline="central">' + escXml(t.text) + '</text>').join('');
    if (r.nadpis.length || r.popisek.length) {
      o.push('<g font-family="' + escXml(pismo) + '" fill="' + tx + '" xml:space="preserve">');
      if (r.nadpis.length) o.push(texty(r.nadpis, r.velNadpis, true));
      if (r.popisek.length) o.push(texty(r.popisek, r.velPopisek, v.tucny));
      o.push('</g>');
    }
    o.push('</svg>');
    return o.join('\n');
  }

  // ---------- PNG: doplnit fyzické rozlišení (pHYs), aby tiskové programy znaly rozměr ----------
  let CRC_T = null;
  function crc32(b, od, do_) {
    if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
    let c = 0xffffffff;
    for (let i = od; i < do_; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function pngDpi(bajty, dpi) {
    const b = bajty instanceof Uint8Array ? bajty : new Uint8Array(bajty);
    const ppm = Math.round(dpi / 0.0254);
    // odstranit existující pHYs, nový vložit hned za IHDR
    const casti = [];
    let i = 8, ihdrKonec = -1;
    while (i < b.length) {
      const len = (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
      const typ = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      const konec = i + 12 + len;
      if (typ !== 'pHYs') casti.push([i, konec]);
      if (typ === 'IHDR') ihdrKonec = casti.length;
      i = konec;
    }
    const phys = new Uint8Array(21);
    const dv = new DataView(phys.buffer);
    dv.setUint32(0, 9); phys.set([0x70, 0x48, 0x59, 0x73], 4);
    dv.setUint32(8, ppm); dv.setUint32(12, ppm); phys[16] = 1;
    dv.setUint32(17, crc32(phys, 4, 17));
    const delka = 8 + casti.reduce((a, [x, y]) => a + y - x, 0) + 21;
    const out = new Uint8Array(delka);
    out.set(b.subarray(0, 8), 0);
    let p = 8;
    casti.forEach(([x, y], k) => {
      out.set(b.subarray(x, y), p); p += y - x;
      if (k + 1 === ihdrKonec) { out.set(phys, p); p += 21; }
    });
    return out;
  }

  // ---------- barvy ----------
  function rgb(hex) {
    const m = s(hex).replace('#', '');
    const h = m.length === 3 ? m.split('').map(x => x + x).join('') : m;
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
  }
  function jas(hex) {
    const lin = rgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function kontrast(a, b) {
    const x = jas(a), y = jas(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  // ---------- tisk: rozměry ----------
  // mm = šířka samotného kódu (bez tiché zóny); vzdálenost čtení ~ 10× šířka kódu (praktické pravidlo)
  function tiskInfo(m, mmKodu) {
    const modul = mmKodu / m.n;
    return { modulMm: modul, vzdalenostCm: mmKodu, varovani: modul < 0.25 ? 'maly-modul' : '' };
  }

  // ---------- dávka: řádky „obsah<TAB>popisek“ nebo CSV se středníkem v uvozovkách ----------
  function davka(text) {
    const out = [];
    s(text).replace(/\r\n?/g, '\n').split('\n').forEach(l => {
      if (!l.trim()) return;
      let obsah = l, popisek = '';
      const tab = l.indexOf('\t');
      if (tab >= 0) { obsah = l.slice(0, tab); popisek = l.slice(tab + 1).split('\t')[0]; }
      else {
        const m = l.match(/^\s*"((?:[^"]|"")*)"\s*[;,]\s*(?:"((?:[^"]|"")*)"|(.*))$/);
        if (m) { obsah = m[1].replace(/""/g, '"'); popisek = m[2] != null ? m[2].replace(/""/g, '"') : m[3]; }
      }
      out.push({ obsah: obsah.trim(), popisek: s(popisek).trim() });
    });
    return out;
  }

  const QRGen = {
    TICHA_NORMA, UROVNE, BEZPECNE_ZAKRYTI, DATA_SLOVA,
    sestav, zkontroluj, rozeber, shrnuti, varovaniUrl, normalizujUrl,
    rezim, bityDat, kapacitaBitu, nejmensiVerze, maxBajtu, utf8,
    matice, jeOko, plochaLoga, podilZakryti, cesty, zalom, rozvrh, svg, pngDpi, crc32,
    kontrast, jas, tiskInfo, davka, escV, escWifi,
  };
  if (typeof module === 'object' && module.exports) module.exports = QRGen;
  else koren.QRGen = QRGen;
})(typeof window !== 'undefined' ? window : globalThis);
