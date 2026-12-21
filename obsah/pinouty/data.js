/* Pinouty konektorů – data.
   Každý konektor: { id, nazev, kat, alias[], popis, pohled, protikus?, tvar, varianty[], pozn[] }
   varianta: { id, nazev, piny: { číslo: {s: signál, p: popis, t: typ, d: barva vodiče} }, tvar?, pohled?, protikus?, pozn? }
   Typ signálu `t`: nap (napájení), zem, data, hod (hodiny), rid (řízení), audio, video, nc (nezapojeno), jine.
   `protikus` = popis zrcadlového pohledu (druhá polovina spoje zepředu); bez něj se zrcadlení nenabízí.
   Rozložení vývodů staví PINKRESBA (kresba.js). */
(function (root) {
  'use strict';
  var K = root.PINKRESBA || (typeof require === 'function' ? require('./kresba.js') : null);

  function P(s, p, t, d) { var o = { s: s, p: p || '', t: t || 'jine' }; if (d) o.d = d; return o; }
  function piny(seznam) {        // [[číslo, signál, popis, typ, barva], …] → mapa
    var m = {};
    seznam.forEach(function (r) { m[String(r[0])] = P(r[1], r[2], r[3], r[4]); });
    return m;
  }

  var KATEGORIE = [
    { id: 'usb', nazev: 'USB' },
    { id: 'video', nazev: 'Obraz' },
    { id: 'audio', nazev: 'Zvuk a hudba' },
    { id: 'sit', nazev: 'Síť a telefon' },
    { id: 'ser', nazev: 'Sériové a průmyslové' },
    { id: 'pc', nazev: 'Uvnitř počítače' },
    { id: 'desky', nazev: 'Vývojové desky a moduly' },
    { id: 'auto', nazev: 'Auto a přívěs' },
    { id: 'nap', nazev: 'Napájení' }
  ];

  var TYPY = [
    { id: 'nap', nazev: 'napájení' },
    { id: 'zem', nazev: 'zem' },
    { id: 'data', nazev: 'data' },
    { id: 'hod', nazev: 'hodiny' },
    { id: 'rid', nazev: 'řízení' },
    { id: 'audio', nazev: 'zvuk' },
    { id: 'video', nazev: 'obraz' },
    { id: 'jine', nazev: 'jiné' },
    { id: 'nc', nazev: 'nezapojeno' }
  ];

  /* Barvy vodičů: název → barva; dvoubarevný vodič se píše „základní/proužek“. */
  var BARVY = {
    'bílá': '#f2f2f2', 'černá': '#1c1c1c', 'červená': '#d93025', 'oranžová': '#f08a1c', 'žlutá': '#f2c81d',
    'zelená': '#2e9e44', 'modrá': '#2a62d4', 'fialová': '#8a3fc7', 'šedá': '#8d9299', 'hnědá': '#7a4a26',
    'růžová': '#f29ac0', 'světle šedá': '#c9cdd2', 'zelenožlutá': ['#2e9e44', '#f2c81d']
  };
  function barvaVodice(nazev) {
    var prvni = String(nazev).split(' nebo ')[0].split(',')[0].trim();
    if (BARVY[prvni] && typeof BARVY[prvni] !== 'string') return BARVY[prvni].slice();
    var c = prvni.split('/');
    return [BARVY[c[0]] || '#888', c[1] ? (BARVY[c[1]] || '#888') : null];
  }

  /* ---------- tvary ---------- */

  // modulární zásuvka (RJ45, RJ11) zepředu, západka dole, kontakty nahoře
  function modularni(n) {
    var krok = 17, w = (n - 1) * krok + 74, s = w / 2;
    return {
      w: w, h: 128,
      obrys: [
        { o: 'obd', x: 4, y: 4, w: w - 8, h: 120, r: 6, tr: 'telo' },
        { o: 'cesta', d: 'M22,16 H' + (w - 22) + ' V86 H' + (s + 28) + ' V108 H' + (s - 28) + ' V86 H22 Z', tr: 'dutina' },
        { o: 'text', x: s, y: 101, t: 'západka' }
      ],
      piny: K.rada(K.cisla(1, n), 37, 38, krok, { tv: 'obd', w: 13, h: 32, rx: 2 })
    };
  }

  function usbA(tri) {
    var w = 236, h = tri ? 112 : 92, t = {
      w: w, h: h,
      obrys: [
        { o: 'obd', x: 4, y: 4, w: w - 8, h: h - 8, r: 5, tr: 'kov' },
        { o: 'obd', x: 14, y: 14, w: w - 28, h: h - 28, r: 2, tr: 'dutina' },
        { o: 'obd', x: 24, y: 18, w: w - 48, h: tri ? 56 : 34, r: 2, tr: 'telo' }
      ],
      piny: K.rada([1, 2, 3, 4], 49, tri ? 58 : 36, 46, { tv: 'obd', w: 34, h: 20 })
    };
    if (tri) t.piny = K.rada([9, 8, 7, 6, 5], 52, 31, 33, { tv: 'obd', w: 24, h: 18 }).concat(t.piny);
    return t;
  }

  var USB_B = {
    w: 150, h: 150,
    obrys: [
      { o: 'cesta', d: 'M30,6 H120 L144,30 V144 H6 V30 Z', tr: 'kov' },
      { o: 'cesta', d: 'M36,18 H114 L132,36 V132 H18 V36 Z', tr: 'dutina' },
      { o: 'obd', x: 44, y: 46, w: 62, h: 58, r: 2, tr: 'telo' }
    ],
    piny: K.rada([2, 1], 56, 34, 38, { tv: 'obd', w: 26, h: 18 }).concat(K.rada([3, 4], 56, 116, 38, { tv: 'obd', w: 26, h: 18 }))
  };

  var USB_C = (function () {
    var w = 316, krok = 23, x0 = (w - 11 * krok) / 2;
    return {
      w: w, h: 112,
      obrys: [
        { o: 'obd', x: 4, y: 18, w: w - 8, h: 76, r: 38, tr: 'kov' },
        { o: 'obd', x: 14, y: 28, w: w - 28, h: 56, r: 28, tr: 'dutina' },
        { o: 'obd', x: 22, y: 51, w: w - 44, h: 10, r: 3, tr: 'telo' }
      ],
      piny: K.rada(K.cisla(1, 12, 'A'), x0, 43, krok, { tv: 'obd', w: 16, h: 13, lp: 'n', rx: 2 })
        .concat(K.rada(K.cisla(12, 1, 'B'), x0, 69, krok, { tv: 'obd', w: 16, h: 13, lp: 's', rx: 2 }))
    };
  })();

  // dvě prostřídané řady plošek v zásuvce (HDMI, DisplayPort)
  function dveRady(horni, dolni, obrys, w, h) {
    var krok = 20, xh = (w - (horni.length - 1) * krok) / 2, xd = (w - (dolni.length - 1) * krok) / 2;
    return {
      w: w, h: h, obrys: obrys,
      piny: K.rada(horni, xh, 30, krok, { tv: 'obd', w: 15, h: 17, rx: 2 }).concat(K.rada(dolni, xd, 56, krok, { tv: 'obd', w: 15, h: 17, rx: 2 }))
    };
  }
  var HDMI = dveRady([19, 17, 15, 13, 11, 9, 7, 5, 3, 1], [18, 16, 14, 12, 10, 8, 6, 4, 2], [
    { o: 'cesta', d: 'M8,6 H236 V52 L214,82 H30 L8,52 Z', tr: 'kov' },
    { o: 'cesta', d: 'M16,14 H228 V49 L210,74 H34 L16,49 Z', tr: 'dutina' }
  ], 244, 88);

  var VGA = (function () {
    var t = K.dsub([[5, 4, 3, 2, 1], [10, 9, 8, 7, 6], [15, 14, 13, 12, 11]], { krok: 34, radek: 27, r: 10.5 });
    t.piny.forEach(function (p, i) { if (i >= 5 && i < 10) p.x -= 17; });   // prostřední řada je o půl rozteče vedle
    return t;
  })();

  var DVI = (function () {
    var krok = 25, x0 = 30, piny = [];
    [0, 1, 2].forEach(function (r) { piny = piny.concat(K.rada(K.cisla(r * 8 + 1, r * 8 + 8), x0, 28 + r * 25, krok, { tv: 'obd', w: 19, h: 19 })); });
    var cx = x0 + 8 * krok + 12;
    piny.push({ c: 'C1', x: cx, y: 30, tv: 'obd', w: 21, h: 19 }, { c: 'C2', x: cx + 44, y: 30, tv: 'obd', w: 21, h: 19 },
      { c: 'C3', x: cx, y: 76, tv: 'obd', w: 21, h: 19 }, { c: 'C4', x: cx + 44, y: 76, tv: 'obd', w: 21, h: 19 },
      { c: 'C5', x: cx + 22, y: 53, tv: 'obd', w: 58, h: 12, rx: 2 });
    var w = cx + 44 + 30;
    return { w: w, h: 106, obrys: [{ o: 'cesta', d: K.obrysD(w, 106), tr: 'kov' }], piny: piny };
  })();

  var DE9_KOLIKY = K.dsub([[1, 2, 3, 4, 5], [6, 7, 8, 9]]);
  var DB25_KOLIKY = K.dsub([K.cisla(1, 13), K.cisla(14, 25)], { krok: 27, r: 10.5 });
  var DB25_DUTINKY = K.dsub([K.cisla(13, 1), K.cisla(25, 14)], { krok: 27, r: 10.5 });

  // zástrčka jack: hrot vlevo, tělo vpravo; segmenty = ['T','R','S'] apod.
  function jack(segmenty) {
    var x = 16, piny = [], obrys = [];
    segmenty.forEach(function (c, i) {
      var posledni = i === segmenty.length - 1, w = i === 0 ? 46 : (posledni ? 84 : 32);
      piny.push({ c: c, x: x + w / 2, y: 45, tv: 'obd', w: w, h: i === 0 ? 30 : 34, rx: i === 0 ? 14 : 2 });
      x += w;
      if (!posledni) { obrys.push({ o: 'obd', x: x, y: 29, w: 5, h: 32, tr: 'telo' }); x += 5; }
    });
    obrys.push({ o: 'obd', x: x, y: 20, w: 70, h: 50, r: 7, tr: 'telo' });
    return { w: x + 80, h: 90, obrys: obrys, piny: piny };
  }

  function kulaty(w, seznam, r, dalsi, klic) {
    var s = w / 2, obrys = [{ o: 'kruh', cx: s, cy: s, r: s - 4, tr: 'kov' }, { o: 'kruh', cx: s, cy: s, r: s - 13, tr: 'dutina' }];
    if (klic === 'nahore') obrys.push({ o: 'obd', x: s - 9, y: 5, w: 18, h: 13, r: 2, tr: 'telo' });
    if (klic === 'dole') obrys.push({ o: 'obd', x: s - 11, y: w - 18, w: 22, h: 13, r: 2, tr: 'telo' });
    return { w: w, h: w, obrys: obrys, piny: K.kruh(seznam, s, s, r, dalsi) };
  }

  // XLR, kolíky zepředu: klíč nahoře
  var XLR3 = kulaty(170, [[1, -70, 44], [2, 70, 44], [3, 180, 42]], 44, { tv: 'kruh', r: 14 }, 'nahore');
  var XLR5 = kulaty(180, [[1, -62], [2, -118], [3, 180], [4, 118], [5, 62]], 50, { tv: 'kruh', r: 13 }, 'nahore');

  // DIN 5 pólů 180° (MIDI): zásuvka zepředu, zářez dole, dutinky v oblouku nahoře
  var DIN5 = kulaty(170, [[1, -90], [4, -45], [2, 0], [5, 45], [3, 90]], 46, { tv: 'kruh', r: 12 }, 'dole');

  // napájecí konektory Mini-Fit (ATX, EPS, PCIe): dvě řady, západka u řady s vyššími čísly
  function minifit(n) {
    var t = K.lista2(K.cisla(1, n / 2), K.cisla(n / 2 + 1, n), { okraj: 120 }), s = t.h / 2;
    t.obrys.push({ o: 'obd', x: t.w - 5, y: s - 22, w: 11, h: 44, r: 2, tr: 'telo' });
    t.w += 8;
    return t;
  }

  // zásuvky přívěsu zepředu (pohled na kontakty zásuvky na autě), zářez dole
  var PRIVES7 = kulaty(200, [[1, 0], [2, 60], [3, 120], [4, 180], [5, 240], [6, 300], [7, 0, 0]], 62, { tv: 'kruh', r: 15 }, 'dole');
  var PRIVES13 = kulaty(250, [
    [1, 0, 40], [2, 90, 40], [3, 180, 40], [4, 270, 40],
    [8, 0, 88], [9, 36, 88], [10, 72, 88], [11, 108, 88], [12, 148, 88], [13, 212, 88], [5, 252, 88], [6, 288, 88], [7, 324, 88]
  ], 88, { tv: 'kruh', r: 14 }, 'dole');

  var OBD = (function () {
    var w = 300, krok = 32, x0 = (w - 7 * krok) / 2;
    return {
      w: w, h: 110,
      obrys: [
        { o: 'cesta', d: 'M14,6 H286 Q296,6 293,16 L276,96 Q274,104 266,104 H34 Q26,104 24,96 L7,16 Q4,6 14,6 Z', tr: 'telo' },
        { o: 'obd', x: 44, y: 50, w: 212, h: 10, r: 3, tr: 'dutina' }
      ],
      piny: K.rada(K.cisla(1, 8), x0, 30, krok, { tv: 'obd', w: 22, h: 20 }).concat(K.rada(K.cisla(9, 16), x0, 80, krok, { tv: 'obd', w: 22, h: 20 }))
    };
  })();

  // autorádio ISO 10487: pohled na kolíky zástrčky (rádio zezadu) – horní blok B, dolní A
  var ISO_RADIO = (function () {
    function blok(pismeno, y) {
      return K.rada([1, 3, 5, 7].map(function (n) { return pismeno + n; }), 62, y + 22, 44, { tv: 'obd', w: 30, h: 20 })
        .concat(K.rada([2, 4, 6, 8].map(function (n) { return pismeno + n; }), 62, y + 56, 44, { tv: 'obd', w: 30, h: 20 }));
    }
    function obrys(y) { return { o: 'cesta', d: 'M30,' + y + ' H226 V' + (y + 78) + ' H30 V' + (y + 62) + ' H8 V' + (y + 40) + ' H30 Z', tr: 'telo' }; }
    return { w: 234, h: 186, obrys: [obrys(6), obrys(100)], piny: blok('B', 6).concat(blok('A', 100)) };
  })();

  var ZASUVKA_E = {
    w: 190, h: 190,
    obrys: [
      { o: 'obd', x: 4, y: 4, w: 182, h: 182, r: 22, tr: 'telo' },
      { o: 'kruh', cx: 95, cy: 95, r: 76, tr: 'dutina' }
    ],
    piny: [
      { c: 'PE', x: 95, y: 52, tv: 'kruh', r: 15 },
      { c: 'L', x: 57, y: 104, tv: 'kruh', r: 15 },
      { c: 'N', x: 133, y: 104, tv: 'kruh', r: 15 }
    ]
  };

  var SOUDEK = {
    w: 170, h: 170,
    obrys: [],
    piny: [
      { c: 'P', x: 85, y: 85, tv: 'kruh', r: 70, posunY: -57 },
      { c: 'S', x: 85, y: 85, tv: 'kruh', r: 17, pod: { o: 'kruh', cx: 85, cy: 85, r: 44, tr: 'dutina' } }
    ]
  };

  // karta SD ze strany kontaktů: zkosený roh vlevo nahoře, plošky u horní hrany
  var SD = {
    w: 250, h: 150,
    obrys: [{ o: 'cesta', d: 'M34,6 H240 Q246,6 246,12 V144 H6 V34 Z', tr: 'telo' }],
    piny: K.rada([9, 1, 2, 3, 4, 5, 6, 7, 8], 30, 46, 24, { tv: 'obd', w: 16, h: 38, rx: 2 })
  };
  SD.piny[0].y = 54; SD.piny[0].h = 30;      // ploška 9 je kratší a posazená níž

  function cisla(od, po) { return K.cisla(od, po); }
  function liche(n) { var v = []; for (var i = 1; i <= n; i += 2) v.push(i); return v; }
  function sude(n) { var v = []; for (var i = 2; i <= n; i += 2) v.push(i); return v; }

  /* ---------- konektory ---------- */

  var RJ45_SIGNALY = {
    1: ['TX+', 'pár 2 · gigabit BI_DA+ · PoE režim A'], 2: ['TX−', 'pár 2 · gigabit BI_DA− · PoE režim A'],
    3: ['RX+', 'pár 3 · gigabit BI_DB+ · PoE režim A'], 4: ['—', 'pár 1 · gigabit BI_DC+ · PoE režim B (+)'],
    5: ['—', 'pár 1 · gigabit BI_DC− · PoE režim B (+)'], 6: ['RX−', 'pár 3 · gigabit BI_DB− · PoE režim A'],
    7: ['—', 'pár 4 · gigabit BI_DD+ · PoE režim B (−)'], 8: ['—', 'pár 4 · gigabit BI_DD− · PoE režim B (−)']
  };
  function rj45(barvy) {
    var m = {};
    barvy.forEach(function (b, i) { var s = RJ45_SIGNALY[i + 1]; m[String(i + 1)] = P(s[0], s[1], s[0] === '—' ? 'jine' : 'data', b); });
    return m;
  }

  var KONEKTORY = [
    /* ================= USB ================= */
    {
      id: 'usb-a', nazev: 'USB-A', kat: 'usb', alias: ['usb a', 'usb 2.0', 'usb 3.0', 'flashka', 'typ a'],
      popis: 'Plochý konektor na počítačích, nabíječkách a flash discích.',
      pohled: 'Zásuvka zepředu, plastový jazýček s kontakty nahoře.',
      protikus: 'Zástrčka zepředu (čelem k sobě), plastový blok dole.',
      tvar: usbA(false),
      varianty: [
        { id: '2', nazev: 'USB 2.0 (4 vývody)', piny: piny([
          [1, 'VBUS', 'napájení +5 V', 'nap', 'červená'],
          [2, 'D−', 'data −', 'data', 'bílá'],
          [3, 'D+', 'data +', 'data', 'zelená'],
          [4, 'GND', 'zem', 'zem', 'černá']
        ]) },
        { id: '3', nazev: 'USB 3.x (9 vývodů)', tvar: usbA(true), piny: piny([
          [1, 'VBUS', 'napájení +5 V', 'nap', 'červená'],
          [2, 'D−', 'data USB 2.0 −', 'data', 'bílá'],
          [3, 'D+', 'data USB 2.0 +', 'data', 'zelená'],
          [4, 'GND', 'zem napájení', 'zem', 'černá'],
          [5, 'SSRX−', 'SuperSpeed příjem −', 'data', 'modrá'],
          [6, 'SSRX+', 'SuperSpeed příjem +', 'data', 'žlutá'],
          [7, 'GND_DRAIN', 'zem signálových párů', 'zem'],
          [8, 'SSTX−', 'SuperSpeed vysílání −', 'data', 'fialová'],
          [9, 'SSTX+', 'SuperSpeed vysílání +', 'data', 'oranžová']
        ]), pozn: ['Pět vývodů SuperSpeed leží v zásuvce hlouběji než čtyři původní; modrý plast obvykle značí USB 3.x.'] }
      ],
      pozn: ['Barvy vodičů platí pro běžné kabely, levné kabely je nemusí dodržet – před zapojením přeměřte.']
    },
    {
      id: 'usb-b', nazev: 'USB-B', kat: 'usb', alias: ['usb b', 'tiskárna', 'typ b', 'arduino uno kabel'],
      popis: 'Hranatý konektor tiskáren, skenerů a starších desek Arduino.',
      pohled: 'Zásuvka zepředu, zkosené rohy nahoře.',
      protikus: 'Zástrčka zepředu (čelem k sobě), zkosené rohy nahoře.',
      tvar: USB_B,
      varianty: [{ id: '2', nazev: 'USB 2.0', piny: piny([
        [1, 'VBUS', 'napájení +5 V', 'nap', 'červená'],
        [2, 'D−', 'data −', 'data', 'bílá'],
        [3, 'D+', 'data +', 'data', 'zelená'],
        [4, 'GND', 'zem', 'zem', 'černá']
      ]) }]
    },
    {
      id: 'usb-c', nazev: 'USB-C', kat: 'usb', alias: ['usb c', 'type-c', 'typ c', 'power delivery', 'thunderbolt', 'cc1', 'cc2'],
      popis: 'Oboustranný konektor s 24 vývody – data, obraz i napájení až 240 W.',
      pohled: 'Zásuvka zepředu: horní řada A1–A12 zleva, dolní řada B12–B1 zleva.',
      tvar: USB_C,
      varianty: [{ id: 'plny', nazev: 'Plné zapojení (24 vývodů)', piny: piny([
        ['A1', 'GND', 'zem', 'zem'], ['A2', 'TX1+', 'SuperSpeed vysílání 1 +', 'data'], ['A3', 'TX1−', 'SuperSpeed vysílání 1 −', 'data'],
        ['A4', 'VBUS', 'napájení 5–48 V', 'nap'], ['A5', 'CC1', 'konfigurační kanál – orientace, role, Power Delivery', 'rid'],
        ['A6', 'D+', 'data USB 2.0 +', 'data'], ['A7', 'D−', 'data USB 2.0 −', 'data'], ['A8', 'SBU1', 'postranní kanál (např. AUX DisplayPortu)', 'jine'],
        ['A9', 'VBUS', 'napájení 5–48 V', 'nap'], ['A10', 'RX2−', 'SuperSpeed příjem 2 −', 'data'], ['A11', 'RX2+', 'SuperSpeed příjem 2 +', 'data'], ['A12', 'GND', 'zem', 'zem'],
        ['B1', 'GND', 'zem', 'zem'], ['B2', 'TX2+', 'SuperSpeed vysílání 2 +', 'data'], ['B3', 'TX2−', 'SuperSpeed vysílání 2 −', 'data'],
        ['B4', 'VBUS', 'napájení 5–48 V', 'nap'], ['B5', 'CC2', 'konfigurační kanál; v zástrčce VCONN pro čip kabelu', 'rid'],
        ['B6', 'D+', 'data USB 2.0 +', 'data'], ['B7', 'D−', 'data USB 2.0 −', 'data'], ['B8', 'SBU2', 'postranní kanál', 'jine'],
        ['B9', 'VBUS', 'napájení 5–48 V', 'nap'], ['B10', 'RX1−', 'SuperSpeed příjem 1 −', 'data'], ['B11', 'RX1+', 'SuperSpeed příjem 1 +', 'data'], ['B12', 'GND', 'zem', 'zem']
      ]) }],
      pozn: [
        'Vývody jsou rozmístěné středově souměrně, proto jde zástrčka zasunout oběma směry.',
        'Aby zdroj vůbec pustil 5 V, musí mít zařízení na CC1 i CC2 odpor 5,1 kΩ proti zemi – častá chyba vlastních desek.',
        'Zástrčka má D+ a D− jen na straně A; zásuvka má oba páry spojené.'
      ]
    },

    {
      id: 'usb-mikro', nazev: 'Micro-USB a Mini-USB (typ B)', kat: 'usb', alias: ['micro usb', 'mini usb', 'microusb', 'micro-b', 'mini-b', 'otg', 'nabíjení telefonu', 'usb id'],
      popis: 'Pětivývodové konektory starších telefonů, powerbank a drobné elektroniky. Micro-B i Mini-B mají stejné pořadí vývodů.',
      pohled: 'Pořadí vývodů v řadě (schéma, ne pohled do konektoru). Při opravě kabelu se řiďte barvami vodičů.',
      tvar: K.lista1([1, 2, 3, 4, 5]),
      varianty: [{ id: 'b', nazev: 'Micro-B / Mini-B', piny: piny([
        [1, 'VBUS', 'napájení +5 V', 'nap', 'červená'],
        [2, 'D−', 'data −', 'data', 'bílá'],
        [3, 'D+', 'data +', 'data', 'zelená'],
        [4, 'ID', 'rozlišení role: v běžném kabelu nezapojen, v redukci OTG spojen se zemí', 'rid'],
        [5, 'GND', 'zem', 'zem', 'černá']
      ]) }],
      pozn: [
        'Kabel má jen čtyři vodiče – vývod ID končí v konektoru.',
        'Redukce OTG má ID spojený se zemí; telefon podle toho pozná, že má napájet připojené zařízení.'
      ]
    },

    /* ================= OBRAZ ================= */
    {
      id: 'hdmi', nazev: 'HDMI (typ A)', kat: 'video', alias: ['hdmi', 'televize', 'monitor', 'tmds', 'cec', 'arc'],
      popis: 'Digitální obraz a zvuk, 19 vývodů.',
      pohled: 'Zásuvka zepředu, širší strana nahoře: liché vývody nahoře (19 … 1), sudé dole (18 … 2).',
      tvar: HDMI,
      varianty: [{ id: 'a', nazev: 'HDMI typ A', piny: piny([
        [1, 'TMDS Data2+', 'obrazová data 2 +', 'video'], [2, 'Data2 stínění', 'stínění páru Data2', 'zem'], [3, 'TMDS Data2−', 'obrazová data 2 −', 'video'],
        [4, 'TMDS Data1+', 'obrazová data 1 +', 'video'], [5, 'Data1 stínění', 'stínění páru Data1', 'zem'], [6, 'TMDS Data1−', 'obrazová data 1 −', 'video'],
        [7, 'TMDS Data0+', 'obrazová data 0 +', 'video'], [8, 'Data0 stínění', 'stínění páru Data0', 'zem'], [9, 'TMDS Data0−', 'obrazová data 0 −', 'video'],
        [10, 'TMDS Clock+', 'hodiny +', 'hod'], [11, 'Clock stínění', 'stínění páru hodin', 'zem'], [12, 'TMDS Clock−', 'hodiny −', 'hod'],
        [13, 'CEC', 'ovládání spotřební elektroniky jedním ovladačem', 'rid'],
        [14, 'Utility / HEAC+', 'rezervováno; od HDMI 1.4 Ethernet a zpětný zvuk (ARC/eARC)', 'jine'],
        [15, 'SCL', 'hodiny DDC (I²C) – čtení EDID monitoru', 'hod'], [16, 'SDA', 'data DDC (I²C)', 'data'],
        [17, 'GND', 'zem DDC a CEC', 'zem'], [18, '+5 V', 'napájení ze zdroje obrazu (monitor smí odebrat nejvýš 50 mA)', 'nap'],
        [19, 'HPD / HEAC−', 'detekce připojení; od HDMI 1.4 Ethernet a zpětný zvuk', 'rid']
      ]) }],
      pozn: ['U HDMI 2.1 (FRL) slouží čtyři páry včetně páru hodin jako datové linky.']
    },
    {
      id: 'vga', nazev: 'VGA (DE-15)', kat: 'video', alias: ['vga', 'd-sub 15', 'hd15', 'de15', 'monitor analog', 'rgb'],
      popis: 'Analogový obraz RGB se synchronizací, 15 vývodů ve třech řadách.',
      pohled: 'Zásuvka na počítači zepředu (dutinky), širší strana nahoře.',
      protikus: 'Zástrčka kabelu zepředu (kolíky), širší strana nahoře.',
      tvar: VGA,
      varianty: [{ id: 'ddc', nazev: 'VGA s DDC2', piny: piny([
        [1, 'RED', 'červená (0,7 V na 75 Ω)', 'video'], [2, 'GREEN', 'zelená', 'video'], [3, 'BLUE', 'modrá', 'video'],
        [4, 'ID2 / RES', 'rezervováno (dříve identifikace monitoru)', 'nc'], [5, 'GND', 'zem (vodorovná synchronizace)', 'zem'],
        [6, 'RED_RTN', 'zem červené', 'zem'], [7, 'GREEN_RTN', 'zem zelené', 'zem'], [8, 'BLUE_RTN', 'zem modré', 'zem'],
        [9, 'KEY / +5 V', 'původně bez kolíku; dnes +5 V pro čtení EDID', 'nap'], [10, 'GND', 'zem (svislá synchronizace, DDC)', 'zem'],
        [11, 'ID0 / RES', 'rezervováno', 'nc'], [12, 'SDA', 'data DDC (I²C)', 'data'],
        [13, 'HSYNC', 'vodorovná synchronizace', 'rid'], [14, 'VSYNC', 'svislá synchronizace', 'rid'], [15, 'SCL', 'hodiny DDC (I²C)', 'hod']
      ]) }]
    },
    {
      id: 'dvi', nazev: 'DVI', kat: 'video', alias: ['dvi-d', 'dvi-i', 'dvi-a', 'dual link', 'monitor'],
      popis: 'Digitální (a u DVI-I i analogový) obraz, 24 vývodů a plochý nůž se čtyřmi analogovými.',
      pohled: 'Zásuvka zepředu, plochý nůž (C5) vpravo.',
      protikus: 'Zástrčka kabelu zepředu, plochý nůž vlevo.',
      tvar: DVI,
      varianty: [{ id: 'i', nazev: 'DVI-I dual link (všechny vývody)', piny: piny([
        [1, 'Data2−', 'digitální data 2 −', 'video'], [2, 'Data2+', 'digitální data 2 +', 'video'], [3, 'Stínění 2/4', 'stínění párů 2 a 4', 'zem'],
        [4, 'Data4−', 'data 4 − (jen dual link)', 'video'], [5, 'Data4+', 'data 4 + (jen dual link)', 'video'],
        [6, 'DDC SCL', 'hodiny DDC (I²C)', 'hod'], [7, 'DDC SDA', 'data DDC (I²C)', 'data'], [8, 'VSYNC', 'analogová svislá synchronizace', 'rid'],
        [9, 'Data1−', 'digitální data 1 −', 'video'], [10, 'Data1+', 'digitální data 1 +', 'video'], [11, 'Stínění 1/3', 'stínění párů 1 a 3', 'zem'],
        [12, 'Data3−', 'data 3 − (jen dual link)', 'video'], [13, 'Data3+', 'data 3 + (jen dual link)', 'video'],
        [14, '+5 V', 'napájení pro čtení EDID', 'nap'], [15, 'GND', 'zem (+5 V a synchronizace)', 'zem'], [16, 'HPD', 'detekce připojení', 'rid'],
        [17, 'Data0−', 'digitální data 0 −', 'video'], [18, 'Data0+', 'digitální data 0 +', 'video'], [19, 'Stínění 0/5', 'stínění párů 0 a 5', 'zem'],
        [20, 'Data5−', 'data 5 − (jen dual link)', 'video'], [21, 'Data5+', 'data 5 + (jen dual link)', 'video'],
        [22, 'Stínění hodin', 'stínění páru hodin', 'zem'], [23, 'Clock+', 'hodiny +', 'hod'], [24, 'Clock−', 'hodiny −', 'hod'],
        ['C1', 'RED', 'analogová červená', 'video'], ['C2', 'GREEN', 'analogová zelená', 'video'], ['C3', 'BLUE', 'analogová modrá', 'video'],
        ['C4', 'HSYNC', 'analogová vodorovná synchronizace', 'rid'], ['C5', 'GND', 'analogová zem (plochý nůž)', 'zem']
      ]) }],
      pozn: [
        'DVI-D nemá vývody C1–C4 a nůž C5 je užší – analogový obraz nepřenese.',
        'Single link nepoužívá vývody 4, 5, 12, 13, 20 a 21.'
      ]
    },

    {
      id: 'displayport', nazev: 'DisplayPort', kat: 'video', alias: ['displayport', 'dp', 'monitor', 'aux', 'mst', 'dp++'],
      popis: 'Digitální obraz a zvuk po čtyřech datových linkách, 20 vývodů.',
      pohled: 'Schéma dvou řad plošek (liché vývody v jedné řadě, sudé ve druhé), ne pohled do konektoru. Platí pro stranu zdroje obrazu.',
      tvar: K.lista2(liche(19), sude(20)),
      varianty: [{ id: 'zdroj', nazev: 'Strana zdroje (počítač)', piny: piny([
        [1, 'ML_Lane0+', 'hlavní linka 0 +', 'video'], [2, 'GND', 'zem', 'zem'], [3, 'ML_Lane0−', 'hlavní linka 0 −', 'video'],
        [4, 'ML_Lane1+', 'hlavní linka 1 +', 'video'], [5, 'GND', 'zem', 'zem'], [6, 'ML_Lane1−', 'hlavní linka 1 −', 'video'],
        [7, 'ML_Lane2+', 'hlavní linka 2 +', 'video'], [8, 'GND', 'zem', 'zem'], [9, 'ML_Lane2−', 'hlavní linka 2 −', 'video'],
        [10, 'ML_Lane3+', 'hlavní linka 3 +', 'video'], [11, 'GND', 'zem', 'zem'], [12, 'ML_Lane3−', 'hlavní linka 3 −', 'video'],
        [13, 'CONFIG1', 'detekce pasivní redukce na HDMI/DVI', 'rid'], [14, 'CONFIG2', 'CEC u podporujících zařízení', 'rid'],
        [15, 'AUX+', 'pomocný kanál + (EDID, řízení linky)', 'data'], [16, 'GND', 'zem', 'zem'], [17, 'AUX−', 'pomocný kanál −', 'data'],
        [18, 'HPD', 'detekce připojení monitoru', 'rid'], [19, 'RETURN', 'zpětný vodič napájení', 'zem'],
        [20, 'DP_PWR', 'napájení 3,3 V až 500 mA (pro redukce a aktivní kabely)', 'nap']
      ]) }],
      pozn: [
        'Na straně monitoru jsou datové linky v opačném pořadí (linka 3 na vývodech 1 a 3, linka 0 na 10 a 12).',
        'Běžný kabel nemá vývod 20 propojený; kabel, který ho propojuje, může způsobit potíže s napájením.'
      ]
    },

    /* ================= ZVUK ================= */
    {
      id: 'jack', nazev: 'Jack 3,5 a 6,3 mm', kat: 'audio', alias: ['jack', 'sluchátka', 'trs', 'trrs', 'ts', 'aux', 'mikrofon', 'headset', 'ctia', 'omtp', 'kytara'],
      popis: 'Zvukový konektor se dvěma až čtyřmi kontakty na jednom kolíku. Značí se od hrotu: T (tip, hrot), R (ring, kroužek), S (sleeve, plášť).',
      pohled: 'Zástrčka z boku, hrot vlevo.',
      tvar: jack(['T', 'R', 'S']),
      varianty: [
        { id: 'trs', nazev: 'TRS – stereo', piny: piny([
          ['T', 'L', 'levý kanál', 'audio'], ['R', 'R', 'pravý kanál', 'audio'], ['S', 'GND', 'společná zem', 'zem']
        ]) },
        { id: 'ts', nazev: 'TS – mono', tvar: jack(['T', 'S']), piny: piny([
          ['T', 'Signál', 'mono signál (kytara, linka)', 'audio'], ['S', 'GND', 'zem a stínění', 'zem']
        ]) },
        { id: 'sym', nazev: 'TRS – symetrické mono', piny: piny([
          ['T', 'Hot (+)', 'signál v kladné polaritě', 'audio'], ['R', 'Cold (−)', 'signál v záporné polaritě', 'audio'], ['S', 'GND', 'stínění', 'zem']
        ]) },
        { id: 'ctia', nazev: 'TRRS – headset CTIA (dnešní telefony)', tvar: jack(['T', 'R1', 'R2', 'S']), piny: piny([
          ['T', 'L', 'levé sluchátko', 'audio'], ['R1', 'R', 'pravé sluchátko', 'audio'], ['R2', 'GND', 'společná zem', 'zem'], ['S', 'MIC', 'mikrofon a tlačítka', 'audio']
        ]) },
        { id: 'omtp', nazev: 'TRRS – headset OMTP (starší telefony)', tvar: jack(['T', 'R1', 'R2', 'S']), piny: piny([
          ['T', 'L', 'levé sluchátko', 'audio'], ['R1', 'R', 'pravé sluchátko', 'audio'], ['R2', 'MIC', 'mikrofon', 'audio'], ['S', 'GND', 'společná zem', 'zem']
        ]) }
      ],
      pozn: ['CTIA a OMTP se liší jen prohozením země a mikrofonu – se špatnou redukcí hrají sluchátka tiše a „dutě“.']
    },
    {
      id: 'xlr3', nazev: 'XLR 3', kat: 'audio', alias: ['xlr', 'cannon', 'mikrofon', 'symetrický', 'dmx 3'],
      popis: 'Symetrický zvuk pro mikrofony a studiovou techniku; tři vývody.',
      pohled: 'Konektor s kolíky zepředu (výstup zařízení, mikrofon), klíč nahoře.',
      protikus: 'Konektor s dutinkami zepředu (vstup zařízení, kabel od mikrofonu), klíč nahoře.',
      tvar: XLR3,
      varianty: [
        { id: 'audio', nazev: 'Symetrický zvuk', piny: piny([
          [1, 'GND', 'stínění, zem', 'zem'], [2, 'Hot (+)', 'signál v kladné polaritě', 'audio'], [3, 'Cold (−)', 'signál v záporné polaritě', 'audio']
        ]) },
        { id: 'dmx', nazev: 'DMX512 na třech vývodech', piny: piny([
          [1, 'GND', 'stínění, společný vodič', 'zem'], [2, 'Data−', 'data −', 'data'], [3, 'Data+', 'data +', 'data']
        ]), pozn: ['Norma DMX512 předepisuje pětipólový XLR; třípólový je rozšířený u levnější techniky.'] }
      ],
      pozn: ['Fantomové napájení +48 V jde po vývodech 2 a 3 proti vývodu 1.']
    },
    {
      id: 'xlr5', nazev: 'XLR 5 (DMX512)', kat: 'audio', alias: ['dmx', 'dmx512', 'světla', 'xlr5'],
      popis: 'Řízení scénického osvětlení protokolem DMX512 (rozhraní RS-485).',
      pohled: 'Konektor s kolíky zepředu (vstup světla, DMX IN), klíč nahoře.',
      protikus: 'Konektor s dutinkami zepředu (výstup pultu, DMX OUT), klíč nahoře.',
      tvar: XLR5,
      varianty: [{ id: 'dmx', nazev: 'DMX512', piny: piny([
        [1, 'GND', 'stínění, společný vodič', 'zem'], [2, 'Data 1−', 'hlavní datový pár −', 'data'], [3, 'Data 1+', 'hlavní datový pár +', 'data'],
        [4, 'Data 2−', 'druhý pár − (volitelný)', 'data'], [5, 'Data 2+', 'druhý pár + (volitelný)', 'data']
      ]) }],
      pozn: ['Poslední zařízení v řetězu má mít zakončovací odpor 120 Ω mezi vývody 2 a 3.']
    },

    {
      id: 'midi', nazev: 'MIDI (DIN 5 pólů)', kat: 'audio', alias: ['midi', 'din 5', 'din5', 'klávesy', 'syntezátor', 'pětikolík', 'din 41524'],
      popis: 'Pětipólový konektor DIN (180°) hudebních nástrojů; MIDI je proudová smyčka 5 mA s optickým oddělením na vstupu.',
      pohled: 'Zásuvka na přístroji zepředu (dutinky), zářez dole.',
      protikus: 'Zástrčka kabelu zepředu (kolíky), zářez dole.',
      tvar: DIN5,
      varianty: [{ id: 'midi', nazev: 'MIDI 1.0', piny: piny([
        [1, '—', 'nezapojeno', 'nc'],
        [2, 'Stínění', 'stínění kabelu – připojené k zemi jen na výstupu (OUT, THRU)', 'zem'],
        [3, '—', 'nezapojeno', 'nc'],
        [4, '+5 V', 'zdroj proudu: +5 V přes odpor 220 Ω', 'nap'],
        [5, 'Data', 'data: vysílač stahuje proud k zemi přes 220 Ω', 'data']
      ]) }],
      pozn: [
        'Na vstupu (IN) vedou vývody 4 a 5 jen na diodu optočlenu a vývod 2 zůstává nezapojený – přístroje tak nejsou spojené zemí.',
        'Kabel MIDI má propojené vývody 2, 4 a 5 jedna k jedné; zvukové kabely DIN mívají zapojení jiné.'
      ]
    },

    /* ================= SÍŤ ================= */
    {
      id: 'rj45', nazev: 'RJ45 (8P8C) – Ethernet', kat: 'sit', alias: ['rj45', 'ethernet', 'lan', 'utp', 'síťový kabel', 't568a', 't568b', 'poe', 'krimpování', 'patch'],
      popis: 'Osmižilový konektor počítačových sítí. Pořadí barev určuje norma TIA-568.',
      pohled: 'Zásuvka zepředu, západka dole.',
      protikus: 'Zástrčka zepředu (špičkou k sobě), západka dole.',
      tvar: modularni(8),
      varianty: [
        { id: 't568b', nazev: 'T568B (nejběžnější)', piny: rj45(['bílá/oranžová', 'oranžová', 'bílá/zelená', 'modrá', 'bílá/modrá', 'zelená', 'bílá/hnědá', 'hnědá']) },
        { id: 't568a', nazev: 'T568A', piny: rj45(['bílá/zelená', 'zelená', 'bílá/oranžová', 'modrá', 'bílá/modrá', 'oranžová', 'bílá/hnědá', 'hnědá']) },
        { id: 'konzole', nazev: 'Konzolový port (Cisco, RS-232)', piny: piny([
          [1, 'RTS', 'výzva k vysílání', 'rid'], [2, 'DTR', 'terminál připraven', 'rid'], [3, 'TxD', 'vysílaná data', 'data'], [4, 'GND', 'zem', 'zem'],
          [5, 'GND', 'zem', 'zem'], [6, 'RxD', 'přijímaná data', 'data'], [7, 'DSR', 'zařízení připraveno', 'rid'], [8, 'CTS', 'povolení vysílat', 'rid']
        ]), pozn: ['Konzolový (rollover) kabel má na druhém konci žíly v obráceném pořadí 8 … 1.'] }
      ],
      pozn: [
        'Když držíte zástrčku západkou dolů, kontakty nahoru a kabelem k sobě, je vývod 1 vlevo.',
        'Přímý kabel má oba konce stejné (dnes obvykle T568B). Křížený má jeden konec T568A a druhý T568B; gigabitová zařízení si křížení řeší sama.',
        'Signály TX/RX platí pro 10/100 Mb/s na straně počítače; gigabit používá všechny čtyři páry obousměrně.',
        'PoE: režim A napájí po párech 1–2 a 3–6, režim B po párech 4–5 (+) a 7–8 (−).'
      ]
    },
    {
      id: 'rj11', nazev: 'RJ11 / RJ12 (6P) – telefon', kat: 'sit', alias: ['rj11', 'rj12', 'rj14', 'telefon', 'telefonní linka', 'adsl', '6p4c', '6p2c'],
      popis: 'Šestipozicový telefonní konektor; podle počtu osazených kontaktů 6P2C (RJ11), 6P4C (RJ14) nebo 6P6C (RJ12).',
      pohled: 'Zásuvka zepředu, západka dole.',
      protikus: 'Zástrčka zepředu (špičkou k sobě), západka dole.',
      tvar: modularni(6),
      varianty: [{ id: 'tel', nazev: 'Telefonní linky', piny: piny([
        [1, 'T3', 'třetí linka (jen 6P6C)', 'jine', 'bílá'],
        [2, 'T2', 'druhá linka (od 6P4C)', 'audio', 'černá'],
        [3, 'R1', 'první linka – vodič b', 'audio', 'červená'],
        [4, 'T1', 'první linka – vodič a', 'audio', 'zelená'],
        [5, 'R2', 'druhá linka (od 6P4C)', 'audio', 'žlutá'],
        [6, 'R3', 'třetí linka (jen 6P6C)', 'jine', 'modrá']
      ]) }],
      pozn: ['Jedna analogová linka nebo DSL používá jen prostřední dvojici (vývody 3 a 4); na polaritě obvykle nezáleží.']
    },

    /* ================= SÉRIOVÉ ================= */
    {
      id: 'de9', nazev: 'DE-9 (D-sub 9)', kat: 'ser', alias: ['db9', 'de9', 'rs232', 'rs-232', 'sériový port', 'com', 'canon 9', 'null modem', 'can', 'canopen'],
      popis: 'Devítipólový D-sub – sériový port RS-232 a sběrnice CAN.',
      pohled: 'Konektor s kolíky zepředu (počítač, zařízení DTE), širší strana nahoře.',
      protikus: 'Konektor s dutinkami zepředu (kabel, modem), širší strana nahoře.',
      tvar: DE9_KOLIKY,
      varianty: [
        { id: 'rs232', nazev: 'RS-232 (strana počítače)', piny: piny([
          [1, 'DCD', 'detekce nosné (vstup)', 'rid'], [2, 'RxD', 'přijímaná data (vstup)', 'data'], [3, 'TxD', 'vysílaná data (výstup)', 'data'],
          [4, 'DTR', 'terminál připraven (výstup)', 'rid'], [5, 'GND', 'signálová zem', 'zem'], [6, 'DSR', 'modem připraven (vstup)', 'rid'],
          [7, 'RTS', 'výzva k vysílání (výstup)', 'rid'], [8, 'CTS', 'povolení vysílat (vstup)', 'rid'], [9, 'RI', 'indikátor zvonění (vstup)', 'rid']
        ]), pozn: [
          'Nulový modem (propojení dvou počítačů): 2↔3, 3↔2, 5↔5, 7↔8, 8↔7, 4↔6+1 a 6+1↔4.',
          'Úrovně RS-232 jsou ±3 až ±15 V – na vývody mikrokontroléru (TTL) jen přes převodník.'
        ] },
        { id: 'can', nazev: 'CAN / CANopen (CiA 303-1)', piny: piny([
          [1, '—', 'rezervováno', 'nc'], [2, 'CAN_L', 'sběrnice CAN, nízká úroveň', 'data'], [3, 'CAN_GND', 'zem sběrnice', 'zem'],
          [4, '—', 'rezervováno', 'nc'], [5, 'CAN_SHLD', 'stínění (volitelné)', 'zem'], [6, 'GND', 'zem (volitelná)', 'zem'],
          [7, 'CAN_H', 'sběrnice CAN, vysoká úroveň', 'data'], [8, '—', 'rezervováno', 'nc'], [9, 'CAN_V+', 'napájení (volitelné)', 'nap']
        ]), pozn: ['Sběrnice se na obou koncích zakončuje odporem 120 Ω mezi CAN_H a CAN_L.'] }
      ]
    },
    {
      id: 'db25', nazev: 'DB-25 (D-sub 25)', kat: 'ser', alias: ['db25', 'lpt', 'paralelní port', 'tiskárna', 'centronics', 'rs232 25'],
      popis: 'Pětadvacetipólový D-sub – paralelní port tiskárny a starší sériový port.',
      pohled: 'Zásuvka na počítači zepředu (dutinky), širší strana nahoře.',
      protikus: 'Zástrčka kabelu zepředu (kolíky), širší strana nahoře.',
      tvar: DB25_DUTINKY,
      varianty: [
        { id: 'lpt', nazev: 'Paralelní port (LPT)', piny: piny([
          [1, 'STROBE', 'potvrzení platných dat', 'rid'], [2, 'D0', 'data bit 0', 'data'], [3, 'D1', 'data bit 1', 'data'], [4, 'D2', 'data bit 2', 'data'],
          [5, 'D3', 'data bit 3', 'data'], [6, 'D4', 'data bit 4', 'data'], [7, 'D5', 'data bit 5', 'data'], [8, 'D6', 'data bit 6', 'data'], [9, 'D7', 'data bit 7', 'data'],
          [10, 'ACK', 'tiskárna data převzala', 'rid'], [11, 'BUSY', 'tiskárna zaneprázdněna', 'rid'], [12, 'PAPER OUT', 'došel papír', 'rid'],
          [13, 'SELECT', 'tiskárna je online', 'rid'], [14, 'AUTOFEED', 'automatický posun řádku', 'rid'], [15, 'ERROR', 'chyba tiskárny', 'rid'],
          [16, 'INIT', 'reset tiskárny', 'rid'], [17, 'SELECT IN', 'výběr tiskárny', 'rid'],
          [18, 'GND', 'zem', 'zem'], [19, 'GND', 'zem', 'zem'], [20, 'GND', 'zem', 'zem'], [21, 'GND', 'zem', 'zem'],
          [22, 'GND', 'zem', 'zem'], [23, 'GND', 'zem', 'zem'], [24, 'GND', 'zem', 'zem'], [25, 'GND', 'zem', 'zem']
        ]) },
        { id: 'rs232', nazev: 'RS-232 (kolíky, strana počítače)', tvar: DB25_KOLIKY,
          pohled: 'Konektor s kolíky zepředu (počítač, zařízení DTE), širší strana nahoře.',
          protikus: 'Konektor s dutinkami zepředu (kabel, modem), širší strana nahoře.',
          piny: piny([
            [1, 'Stínění', 'ochranná zem', 'zem'], [2, 'TxD', 'vysílaná data (výstup)', 'data'], [3, 'RxD', 'přijímaná data (vstup)', 'data'],
            [4, 'RTS', 'výzva k vysílání (výstup)', 'rid'], [5, 'CTS', 'povolení vysílat (vstup)', 'rid'], [6, 'DSR', 'modem připraven (vstup)', 'rid'],
            [7, 'GND', 'signálová zem', 'zem'], [8, 'DCD', 'detekce nosné (vstup)', 'rid'],
            [9, '—', 'zkušební napětí (málokdy)', 'nc'], [10, '—', 'zkušební napětí (málokdy)', 'nc'], [11, '—', 'nepoužito', 'nc'], [12, '—', 'druhý kanál (málokdy)', 'nc'], [13, '—', 'druhý kanál (málokdy)', 'nc'],
            [14, '—', 'druhý kanál (málokdy)', 'nc'], [15, 'TxC', 'hodiny vysílání (synchronní provoz)', 'hod'], [16, '—', 'druhý kanál (málokdy)', 'nc'],
            [17, 'RxC', 'hodiny příjmu (synchronní provoz)', 'hod'], [18, '—', 'místní smyčka (málokdy)', 'nc'], [19, '—', 'druhý kanál (málokdy)', 'nc'],
            [20, 'DTR', 'terminál připraven (výstup)', 'rid'], [21, '—', 'vzdálená smyčka (málokdy)', 'nc'], [22, 'RI', 'indikátor zvonění (vstup)', 'rid'],
            [23, '—', 'volba rychlosti (málokdy)', 'nc'], [24, '—', 'vnější hodiny (málokdy)', 'nc'], [25, '—', 'zkušební režim (málokdy)', 'nc']
          ]) }
      ]
    },

    /* ================= UVNITŘ POČÍTAČE ================= */
    {
      id: 'atx24', nazev: 'ATX 24 vývodů (základní deska)', kat: 'pc', alias: ['atx', 'zdroj', 'napájení desky', '24 pin', '20 pin', 'ps_on', 'zelený vodič', 'spuštění zdroje'],
      popis: 'Hlavní napájecí konektor základní desky (Molex Mini-Fit Jr.).',
      pohled: 'Zástrčka kabelu ze strany vodičů (stejně vypadá zásuvka na desce shora). Řada 13–24 je u západky, vývod 1 leží proti vývodu 13.',
      tvar: minifit(24),
      varianty: [{ id: 'atx2', nazev: 'ATX 2.x', piny: piny([
        [1, '+3,3 V', 'napájení 3,3 V', 'nap', 'oranžová'], [2, '+3,3 V', 'napájení 3,3 V', 'nap', 'oranžová'], [3, 'COM', 'zem', 'zem', 'černá'],
        [4, '+5 V', 'napájení 5 V', 'nap', 'červená'], [5, 'COM', 'zem', 'zem', 'černá'], [6, '+5 V', 'napájení 5 V', 'nap', 'červená'],
        [7, 'COM', 'zem', 'zem', 'černá'], [8, 'PWR_OK', 'zdroj hlásí ustálená napětí', 'rid', 'šedá'],
        [9, '+5 VSB', 'pohotovostní 5 V – je tu i při vypnutém počítači', 'nap', 'fialová'],
        [10, '+12 V', 'napájení 12 V', 'nap', 'žlutá'], [11, '+12 V', 'napájení 12 V', 'nap', 'žlutá'], [12, '+3,3 V', 'napájení 3,3 V', 'nap', 'oranžová'],
        [13, '+3,3 V', 'napájení 3,3 V (tenký hnědý vodič navíc snímá napětí)', 'nap', 'oranžová'], [14, '−12 V', 'záporné napájení', 'nap', 'modrá'],
        [15, 'COM', 'zem', 'zem', 'černá'], [16, 'PS_ON#', 'zapnutí zdroje spojením se zemí', 'rid', 'zelená'],
        [17, 'COM', 'zem', 'zem', 'černá'], [18, 'COM', 'zem', 'zem', 'černá'], [19, 'COM', 'zem', 'zem', 'černá'],
        [20, 'NC', 'nezapojeno (dříve −5 V, bílý vodič)', 'nc'],
        [21, '+5 V', 'napájení 5 V', 'nap', 'červená'], [22, '+5 V', 'napájení 5 V', 'nap', 'červená'], [23, '+5 V', 'napájení 5 V', 'nap', 'červená'],
        [24, 'COM', 'zem', 'zem', 'černá']
      ]) }],
      pozn: [
        'Správnou stranu poznáte podle barev: zelený vodič (PS_ON#) je jediný a patří na vývod 16, fialový na vývod 9.',
        'Zdroj bez desky spustíte propojením zeleného vodiče (16) s kterýmkoli černým; některé zdroje k tomu potřebují zátěž.',
        'Starší dvacetivývodový konektor nemá vývody 11, 12, 23 a 24.',
        'Zdroje s jednobarevnými (černými) vodiči a modulární kabely barvy nedodržují – modulární kabely různých výrobců nejsou zaměnitelné.'
      ]
    },
    {
      id: 'eps-pcie', nazev: 'Napájení procesoru a grafiky (EPS, PCIe)', kat: 'pc', alias: ['eps', 'eps12v', 'atx12v', 'p4', 'cpu napájení', 'pcie', 'pci express', '6 pin', '8 pin', '6+2', 'grafická karta napájení'],
      popis: 'Přídavné napájení 12 V: procesor (ATX12V 4 a EPS12V 8 vývodů) a grafická karta (PCIe 6 a 8 vývodů). Konektory vypadají podobně, ale mají obrácené řady.',
      pohled: 'Zástrčka kabelu ze strany vodičů. Řada s vyššími čísly je u západky.',
      tvar: minifit(8),
      varianty: [
        { id: 'eps8', nazev: 'EPS12V 8 vývodů (procesor)', piny: piny([
          [1, 'COM', 'zem', 'zem', 'černá'], [2, 'COM', 'zem', 'zem', 'černá'], [3, 'COM', 'zem', 'zem', 'černá'], [4, 'COM', 'zem', 'zem', 'černá'],
          [5, '+12 V', 'napájení procesoru', 'nap', 'žlutá'], [6, '+12 V', 'napájení procesoru', 'nap', 'žlutá'], [7, '+12 V', 'napájení procesoru', 'nap', 'žlutá'], [8, '+12 V', 'napájení procesoru', 'nap', 'žlutá']
        ]) },
        { id: 'atx12v4', nazev: 'ATX12V 4 vývody (procesor)', tvar: minifit(4), piny: piny([
          [1, 'COM', 'zem', 'zem', 'černá'], [2, 'COM', 'zem', 'zem', 'černá'], [3, '+12 V', 'napájení procesoru', 'nap', 'žlutá'], [4, '+12 V', 'napájení procesoru', 'nap', 'žlutá']
        ]) },
        { id: 'pcie8', nazev: 'PCIe 8 vývodů (grafika, 150 W)', piny: piny([
          [1, '+12 V', 'napájení karty', 'nap', 'žlutá'], [2, '+12 V', 'napájení karty', 'nap', 'žlutá'], [3, '+12 V', 'napájení karty', 'nap', 'žlutá'],
          [4, 'SENSE1', 'detekce osmivývodového kabelu (spojeno se zemí)', 'rid', 'černá'],
          [5, 'COM', 'zem', 'zem', 'černá'], [6, 'SENSE0', 'detekce připojeného kabelu (spojeno se zemí)', 'rid', 'černá'],
          [7, 'COM', 'zem', 'zem', 'černá'], [8, 'COM', 'zem', 'zem', 'černá']
        ]) },
        { id: 'pcie6', nazev: 'PCIe 6 vývodů (grafika, 75 W)', tvar: minifit(6), piny: piny([
          [1, '+12 V', 'napájení karty', 'nap', 'žlutá'], [2, '+12 V', 'napájení karty (podle normy nemusí být zapojen)', 'nap', 'žlutá'], [3, '+12 V', 'napájení karty', 'nap', 'žlutá'],
          [4, 'COM', 'zem', 'zem', 'černá'], [5, 'SENSE', 'detekce připojeného kabelu (spojeno se zemí)', 'rid', 'černá'], [6, 'COM', 'zem', 'zem', 'černá']
        ]) }
      ],
      pozn: [
        'U EPS je u západky řada +12 V, u PCIe řada zemí. Konektory mají odlišné klíčování tvarem dutinek, ale silou zasunout jdou – záměna znamená zkrat 12 V na zem.',
        'Modulární kabely různých výrobců zdrojů nejsou zaměnitelné, i když konektor pasuje.'
      ]
    },
    {
      id: 'ventilator', nazev: 'Ventilátor 3 a 4 vývody', kat: 'pc', alias: ['fan', 'větrák', 'pwm', 'chladič', 'tacho', 'otáčky'],
      popis: 'Konektor ventilátorů na základní desce (rozteč 2,54 mm).',
      pohled: 'Zásuvka kabelu ventilátoru; vývod 1 je na kraji, čtvrtý vývod (PWM) je ten mimo vodicí lištu na desce.',
      tvar: K.lista1([1, 2, 3, 4]),
      varianty: [
        { id: '4', nazev: '4 vývody (PWM)', piny: piny([
          [1, 'GND', 'zem', 'zem', 'černá'], [2, '+12 V', 'napájení', 'nap', 'žlutá'],
          [3, 'TACH', 'otáčkoměr – 2 impulzy na otáčku, otevřený kolektor', 'rid', 'zelená'],
          [4, 'PWM', 'řízení otáček, 25 kHz, úroveň 5 V', 'rid', 'modrá']
        ]) },
        { id: '3', nazev: '3 vývody', tvar: K.lista1([1, 2, 3]), piny: piny([
          [1, 'GND', 'zem', 'zem', 'černá'], [2, '+12 V', 'napájení; otáčky se řídí změnou napětí', 'nap', 'červená'],
          [3, 'TACH', 'otáčkoměr – 2 impulzy na otáčku', 'rid', 'žlutá']
        ]) }
      ],
      pozn: ['Třívývodový ventilátor jde zapojit do čtyřvývodové lišty – vodicí lišta pustí konektor jen na vývody 1–3.']
    },
    {
      id: 'molex', nazev: 'Molex 4 vývody (periferie)', kat: 'pc', alias: ['molex', 'napájení disku', 'ide napájení', 'amp mate-n-lok', 'berg', 'disketová mechanika'],
      popis: 'Starší napájecí konektor disků a mechanik; menší varianta (Berg) napájela disketové mechaniky.',
      pohled: 'Vývody v řadě; orientaci určují zkosené rohy konektoru a barvy vodičů.',
      tvar: K.lista1([1, 2, 3, 4]),
      varianty: [
        { id: 'molex', nazev: 'Molex 8981 (5,25″)', piny: piny([
          [1, '+12 V', 'napájení motorů', 'nap', 'žlutá'], [2, 'GND', 'zem', 'zem', 'černá'], [3, 'GND', 'zem', 'zem', 'černá'], [4, '+5 V', 'napájení elektroniky', 'nap', 'červená']
        ]) },
        { id: 'berg', nazev: 'Berg (3,5″ disketová mechanika)', piny: piny([
          [1, '+5 V', 'napájení elektroniky', 'nap', 'červená'], [2, 'GND', 'zem', 'zem', 'černá'], [3, 'GND', 'zem', 'zem', 'černá'], [4, '+12 V', 'napájení motorů', 'nap', 'žlutá']
        ]), pozn: ['Pořadí napětí je proti velkému Molexu obrácené.'] }
      ]
    },
    {
      id: 'sata', nazev: 'SATA – data a napájení', kat: 'pc', alias: ['sata', 'disk', 'ssd', 'hdd', 'napájení sata'],
      popis: 'Datový (7 vývodů) a napájecí (15 vývodů) konektor disků; oba mají zámek tvaru L.',
      pohled: 'Vývody v řadě. U napájecího konektoru prozradí orientaci barvy vodičů: oranžová (3,3 V), černá, červená (5 V), černá, žlutá (12 V).',
      tvar: K.lista1(cisla(1, 15), { krok: 23 }),
      varianty: [
        { id: 'nap', nazev: 'Napájecí (15 vývodů)', piny: piny([
          [1, '+3,3 V', 'napájení 3,3 V', 'nap', 'oranžová'], [2, '+3,3 V', 'napájení 3,3 V', 'nap', 'oranžová'],
          [3, '+3,3 V / PWDIS', 'napájení 3,3 V; u novějších disků vypnutí napájení', 'nap', 'oranžová'],
          [4, 'GND', 'zem', 'zem', 'černá'], [5, 'GND', 'zem', 'zem', 'černá'], [6, 'GND', 'zem', 'zem', 'černá'],
          [7, '+5 V', 'napájení 5 V (předběžné nabití)', 'nap', 'červená'], [8, '+5 V', 'napájení 5 V', 'nap', 'červená'], [9, '+5 V', 'napájení 5 V', 'nap', 'červená'],
          [10, 'GND', 'zem', 'zem', 'černá'], [11, 'DAS / DSS', 'indikace činnosti, postupný rozběh', 'rid'], [12, 'GND', 'zem', 'zem', 'černá'],
          [13, '+12 V', 'napájení 12 V (předběžné nabití)', 'nap', 'žlutá'], [14, '+12 V', 'napájení 12 V', 'nap', 'žlutá'], [15, '+12 V', 'napájení 12 V', 'nap', 'žlutá']
        ]), pozn: ['Disk s funkcí PWDIS se na zdroji, který drží na vývodu 3 napětí 3,3 V, neroztočí – pomůže redukce z Molexu bez oranžového vodiče.'] },
        { id: 'data', nazev: 'Datový (7 vývodů)', tvar: K.lista1(cisla(1, 7)), piny: piny([
          [1, 'GND', 'zem', 'zem'], [2, 'A+', 'vysílání řadiče +', 'data'], [3, 'A−', 'vysílání řadiče −', 'data'], [4, 'GND', 'zem', 'zem'],
          [5, 'B−', 'příjem řadiče −', 'data'], [6, 'B+', 'příjem řadiče +', 'data'], [7, 'GND', 'zem', 'zem']
        ]) }
      ]
    },
    {
      id: 'usb-header', nazev: 'Vnitřní lišta USB 2.0', kat: 'pc', alias: ['usb header', 'přední panel usb', 'základní deska usb', 'f_usb'],
      popis: 'Lišta 2×5 na základní desce pro dva porty USB 2.0 předního panelu.',
      pohled: 'Lišta shora; vývod 1 bývá na desce označený, pozice 9 je bez kolíku (klíč).',
      tvar: K.lista2(liche(9), sude(10)),
      varianty: [{ id: 'usb2', nazev: 'USB 2.0 (dva porty)', piny: piny([
        [1, 'VCC', '+5 V, port 1', 'nap', 'červená'], [2, 'VCC', '+5 V, port 2', 'nap', 'červená'],
        [3, 'D−', 'data −, port 1', 'data', 'bílá'], [4, 'D−', 'data −, port 2', 'data', 'bílá'],
        [5, 'D+', 'data +, port 1', 'data', 'zelená'], [6, 'D+', 'data +, port 2', 'data', 'zelená'],
        [7, 'GND', 'zem, port 1', 'zem', 'černá'], [8, 'GND', 'zem, port 2', 'zem', 'černá'],
        [9, 'klíč', 'bez kolíku', 'nc'], [10, 'NC', 'nezapojeno / stínění', 'nc']
      ]) }],
      pozn: ['Záměna s lištou jiného určení (např. sériový port) může zničit připojené zařízení – +5 V je hned na vývodech 1 a 2.']
    },
    {
      id: 'predni-panel', nazev: 'Přední panel skříně', kat: 'pc', alias: ['front panel', 'f_panel', 'power switch', 'reset', 'hdd led', 'tlačítko zapnutí', 'jfp1'],
      popis: 'Lišta 2×5 na základní desce pro tlačítka a kontrolky skříně (rozložení podle Intelu).',
      pohled: 'Lišta shora; pozice 10 je bez kolíku (klíč).',
      tvar: K.lista2(liche(9), sude(10)),
      varianty: [{ id: 'intel', nazev: 'Rozložení Intel', piny: piny([
        [1, 'HDD LED +', 'kontrolka disku, anoda', 'jine'], [2, 'PWR LED +', 'kontrolka napájení, anoda', 'jine'],
        [3, 'HDD LED −', 'kontrolka disku, katoda', 'jine'], [4, 'PWR LED −', 'kontrolka napájení, katoda', 'jine'],
        [5, 'RESET GND', 'tlačítko reset – zem', 'zem'], [6, 'PWR SW', 'tlačítko zapnutí', 'rid'],
        [7, 'RESET', 'tlačítko reset', 'rid'], [8, 'PWR SW GND', 'tlačítko zapnutí – zem', 'zem'],
        [9, '+5 V', 'rezervováno / +5 V', 'nap'], [10, 'klíč', 'bez kolíku', 'nc']
      ]) }],
      pozn: [
        'U tlačítek na polaritě nezáleží, u kontrolek ano.',
        'Někteří výrobci desek používají vlastní rozložení – rozhoduje potisk desky a příručka.'
      ]
    },
    {
      id: 'hd-audio', nazev: 'Zvuk předního panelu (HD Audio)', kat: 'pc', alias: ['aafp', 'f_audio', 'jaud1', 'hd audio', 'přední zvuk', 'sluchátka přední panel'],
      popis: 'Lišta 2×5 pro sluchátkový a mikrofonní konektor na skříni.',
      pohled: 'Lišta shora; pozice 8 je bez kolíku (klíč).',
      tvar: K.lista2(liche(9), sude(10)),
      varianty: [{ id: 'hda', nazev: 'HD Audio', piny: piny([
        [1, 'MIC L', 'mikrofon, levý kanál', 'audio'], [2, 'GND', 'analogová zem', 'zem'],
        [3, 'MIC R', 'mikrofon, pravý kanál', 'audio'], [4, 'PRESENCE#', 'přítomnost panelu HD Audio', 'rid'],
        [5, 'OUT R', 'sluchátka, pravý kanál', 'audio'], [6, 'SENSE1', 'detekce zasunutí mikrofonu', 'rid'],
        [7, 'SENSE SEND', 'společný vodič detekce', 'rid'], [8, 'klíč', 'bez kolíku', 'nc'],
        [9, 'OUT L', 'sluchátka, levý kanál', 'audio'], [10, 'SENSE2', 'detekce zasunutí sluchátek', 'rid']
      ]) }]
    },

    /* ================= VÝVOJOVÉ DESKY ================= */
    {
      id: 'rpi', nazev: 'Raspberry Pi – GPIO 40', kat: 'desky', alias: ['raspberry', 'rpi', 'gpio', 'malina', 'pi zero', 'pi 4', 'pi 5', 'i2c', 'spi', 'uart'],
      popis: 'Čtyřicetivývodová lišta všech desek Raspberry Pi od modelu B+ (i Zero, 3, 4 a 5).',
      pohled: 'Deska shora, lišta na pravém okraji, porty USB dole. Vývod 1 je vlevo nahoře (blíž středu desky).',
      tvar: K.lista2(liche(39), sude(40), { tv: 'kruh' }),
      varianty: [{ id: 'gpio', nazev: 'GPIO (číslování BCM)', piny: piny([
        [1, '3V3', 'napájení 3,3 V', 'nap'], [2, '5V', 'napájení 5 V', 'nap'],
        [3, 'GPIO2 · SDA', 'I²C1 data (pull-up 1,8 kΩ na desce)', 'data'], [4, '5V', 'napájení 5 V', 'nap'],
        [5, 'GPIO3 · SCL', 'I²C1 hodiny (pull-up 1,8 kΩ na desce)', 'hod'], [6, 'GND', 'zem', 'zem'],
        [7, 'GPIO4', 'GPCLK0; výchozí vývod 1-Wire', 'jine'], [8, 'GPIO14 · TXD', 'UART vysílání', 'data'],
        [9, 'GND', 'zem', 'zem'], [10, 'GPIO15 · RXD', 'UART příjem', 'data'],
        [11, 'GPIO17', 'obecný vstup/výstup', 'jine'], [12, 'GPIO18 · PWM0', 'PWM0; hodiny PCM (I²S)', 'jine'],
        [13, 'GPIO27', 'obecný vstup/výstup', 'jine'], [14, 'GND', 'zem', 'zem'],
        [15, 'GPIO22', 'obecný vstup/výstup', 'jine'], [16, 'GPIO23', 'obecný vstup/výstup', 'jine'],
        [17, '3V3', 'napájení 3,3 V', 'nap'], [18, 'GPIO24', 'obecný vstup/výstup', 'jine'],
        [19, 'GPIO10 · MOSI', 'SPI0 data z Pi', 'data'], [20, 'GND', 'zem', 'zem'],
        [21, 'GPIO9 · MISO', 'SPI0 data do Pi', 'data'], [22, 'GPIO25', 'obecný vstup/výstup', 'jine'],
        [23, 'GPIO11 · SCLK', 'SPI0 hodiny', 'hod'], [24, 'GPIO8 · CE0', 'SPI0 výběr zařízení 0', 'rid'],
        [25, 'GND', 'zem', 'zem'], [26, 'GPIO7 · CE1', 'SPI0 výběr zařízení 1', 'rid'],
        [27, 'GPIO0 · ID_SD', 'I²C paměti EEPROM rozšiřující desky (HAT) – nepoužívat', 'data'], [28, 'GPIO1 · ID_SC', 'I²C paměti EEPROM rozšiřující desky (HAT) – nepoužívat', 'hod'],
        [29, 'GPIO5', 'obecný vstup/výstup', 'jine'], [30, 'GND', 'zem', 'zem'],
        [31, 'GPIO6', 'obecný vstup/výstup', 'jine'], [32, 'GPIO12 · PWM0', 'PWM0', 'jine'],
        [33, 'GPIO13 · PWM1', 'PWM1', 'jine'], [34, 'GND', 'zem', 'zem'],
        [35, 'GPIO19 · PWM1', 'PWM1; SPI1 MISO; PCM výběr slova', 'jine'], [36, 'GPIO16', 'obecný vstup/výstup; SPI1 CE2', 'jine'],
        [37, 'GPIO26', 'obecný vstup/výstup', 'jine'], [38, 'GPIO20', 'SPI1 MOSI; PCM vstup dat', 'jine'],
        [39, 'GND', 'zem', 'zem'], [40, 'GPIO21', 'SPI1 hodiny; PCM výstup dat', 'jine']
      ]) }],
      pozn: [
        'Vývody GPIO pracují s 3,3 V a nesnesou 5 V – signál z pětivoltové logiky veďte přes převodník úrovní nebo dělič.',
        'Z jednoho vývodu berte nejvýš jednotky mA (bezpečně do 16 mA, v součtu asi 50 mA).',
        'Čísla GPIO (BCM) se liší od čísel vývodů na liště – v programu si ověřte, které číslování knihovna čeká.'
      ]
    },
    {
      id: 'arduino-uno', nazev: 'Arduino Uno R3', kat: 'desky', alias: ['arduino', 'uno', 'atmega328', 'shield', 'pwm', 'analogový vstup'],
      popis: 'Lišty desky Arduino Uno R3 a kompatibilních (rozložení pro shieldy).',
      pohled: 'Deska shora, konektor USB nahoře. Vlevo napájení a analogové vstupy, vpravo digitální vývody.',
      tvar: K.lista2(
        ['NC', 'IOREF', 'RESET', '3V3', '5V', ['GND1', 'GND'], ['GND2', 'GND'], 'VIN', null, 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
        ['SCL', 'SDA', 'AREF', ['GND3', 'GND'], 'D13', 'D12', 'D11', 'D10', 'D9', 'D8', null, 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'],
        { siroky: true }),
      varianty: [{ id: 'r3', nazev: 'Uno R3', piny: piny([
        ['NC', '—', 'nezapojeno', 'nc'], ['IOREF', 'IOREF', 'napětí logiky desky (5 V) – pro shieldy', 'nap'], ['RESET', 'RESET', 'reset, aktivní v nule', 'rid'],
        ['3V3', '3,3 V', 'výstup 3,3 V, nejvýš 50 mA', 'nap'], ['5V', '5 V', 'napájení 5 V', 'nap'],
        ['GND1', 'GND', 'zem', 'zem'], ['GND2', 'GND', 'zem', 'zem'], ['VIN', 'VIN', 'vstup napájení 7–12 V (před stabilizátorem)', 'nap'],
        ['A0', 'A0', 'analogový vstup 0 (D14)', 'jine'], ['A1', 'A1', 'analogový vstup 1 (D15)', 'jine'], ['A2', 'A2', 'analogový vstup 2 (D16)', 'jine'],
        ['A3', 'A3', 'analogový vstup 3 (D17)', 'jine'], ['A4', 'A4 · SDA', 'analogový vstup 4; I²C data', 'data'], ['A5', 'A5 · SCL', 'analogový vstup 5; I²C hodiny', 'hod'],
        ['SCL', 'SCL', 'I²C hodiny (spojeno s A5)', 'hod'], ['SDA', 'SDA', 'I²C data (spojeno s A4)', 'data'], ['AREF', 'AREF', 'referenční napětí převodníku', 'jine'],
        ['GND3', 'GND', 'zem', 'zem'],
        ['D13', 'SCK · LED', 'SPI hodiny; vestavěná LED', 'hod'], ['D12', 'MISO', 'SPI data do desky', 'data'], ['D11', 'MOSI · PWM', 'SPI data z desky; PWM', 'data'],
        ['D10', 'SS · PWM', 'SPI výběr zařízení; PWM', 'rid'], ['D9', 'PWM', 'digitální vývod s PWM', 'jine'], ['D8', 'D8', 'digitální vývod', 'jine'],
        ['D7', 'D7', 'digitální vývod', 'jine'], ['D6', 'PWM', 'digitální vývod s PWM', 'jine'], ['D5', 'PWM', 'digitální vývod s PWM', 'jine'],
        ['D4', 'D4', 'digitální vývod', 'jine'], ['D3', 'INT1 · PWM', 'vnější přerušení 1; PWM', 'jine'], ['D2', 'INT0', 'vnější přerušení 0', 'jine'],
        ['D1', 'TX', 'UART vysílání (sdíleno s USB)', 'data'], ['D0', 'RX', 'UART příjem (sdíleno s USB)', 'data']
      ]) }],
      pozn: ['Vývody D0 a D1 používá i převodník USB – při nahrávání programu na nich nesmí nic vysílat.']
    },
    {
      id: 'isp', nazev: 'AVR ISP (ICSP)', kat: 'desky', alias: ['icsp', 'isp', 'avr', 'programátor', 'usbasp', 'atmel', 'bootloader'],
      popis: 'Programovací lišta mikrokontrolérů AVR (rozhraní SPI).',
      pohled: 'Lišta na desce shora; vývod 1 bývá označen tečkou nebo čtvercovou ploškou.',
      tvar: K.lista2([1, 3, 5], [2, 4, 6]),
      varianty: [
        { id: '6', nazev: '6 vývodů', piny: piny([
          [1, 'MISO', 'data z mikrokontroléru', 'data'], [2, 'VCC', 'napájení cílové desky', 'nap'], [3, 'SCK', 'hodiny', 'hod'],
          [4, 'MOSI', 'data do mikrokontroléru', 'data'], [5, 'RESET', 'reset, aktivní v nule', 'rid'], [6, 'GND', 'zem', 'zem']
        ]) },
        { id: '10', nazev: '10 vývodů (starší)', tvar: K.lista2(liche(9), sude(10)), piny: piny([
          [1, 'MOSI', 'data do mikrokontroléru', 'data'], [2, 'VCC', 'napájení cílové desky', 'nap'], [3, 'NC', 'nezapojeno', 'nc'], [4, 'GND', 'zem', 'zem'],
          [5, 'RESET', 'reset, aktivní v nule', 'rid'], [6, 'GND', 'zem', 'zem'], [7, 'SCK', 'hodiny', 'hod'], [8, 'GND', 'zem', 'zem'],
          [9, 'MISO', 'data z mikrokontroléru', 'data'], [10, 'GND', 'zem', 'zem']
        ]) }
      ]
    },
    {
      id: 'jtag', nazev: 'JTAG / SWD (ARM)', kat: 'desky', alias: ['jtag', 'swd', 'st-link', 'j-link', 'cortex', 'stm32', 'ladění', 'debug', 'swdio', 'swclk'],
      popis: 'Ladicí konektory mikrokontrolérů ARM: klasický 2×10 s roztečí 2,54 mm a menší 2×5 s roztečí 1,27 mm.',
      pohled: 'Lišta na desce shora; vývod 1 je označen na desce, klíč konektoru je na straně lichých vývodů.',
      tvar: K.lista2(liche(19), sude(20)),
      varianty: [
        { id: '20', nazev: 'ARM JTAG 20 vývodů', piny: piny([
          [1, 'VTref', 'napětí cílové desky (referenční)', 'nap'], [2, 'NC', 'nezapojeno (někdy napájení)', 'nc'],
          [3, 'nTRST', 'reset rozhraní JTAG', 'rid'], [4, 'GND', 'zem', 'zem'],
          [5, 'TDI', 'data do cíle', 'data'], [6, 'GND', 'zem', 'zem'],
          [7, 'TMS · SWDIO', 'volba režimu; data SWD', 'data'], [8, 'GND', 'zem', 'zem'],
          [9, 'TCK · SWCLK', 'hodiny', 'hod'], [10, 'GND', 'zem', 'zem'],
          [11, 'RTCK', 'vrácené hodiny (adaptivní taktování)', 'hod'], [12, 'GND', 'zem', 'zem'],
          [13, 'TDO · SWO', 'data z cíle; trasovací výstup', 'data'], [14, 'GND', 'zem', 'zem'],
          [15, 'nRESET', 'reset cílového procesoru', 'rid'], [16, 'GND', 'zem', 'zem'],
          [17, 'DBGRQ', 'nezapojeno (dříve žádost o ladění)', 'nc'], [18, 'GND', 'zem', 'zem'],
          [19, '5V-Supply', 'nezapojeno; některé sondy zde dávají 5 V', 'nc'], [20, 'GND', 'zem', 'zem']
        ]) },
        { id: '10', nazev: 'Cortex Debug 10 vývodů', tvar: K.lista2(liche(9), sude(10)), piny: piny([
          [1, 'VTref', 'napětí cílové desky (referenční)', 'nap'], [2, 'SWDIO · TMS', 'data SWD; volba režimu JTAG', 'data'],
          [3, 'GND', 'zem', 'zem'], [4, 'SWCLK · TCK', 'hodiny', 'hod'],
          [5, 'GND', 'zem', 'zem'], [6, 'SWO · TDO', 'trasovací výstup; data z cíle', 'data'],
          [7, 'klíč', 'bez kolíku', 'nc'], [8, 'NC · TDI', 'nezapojeno; data do cíle u JTAG', 'data'],
          [9, 'GNDDetect', 'detekce připojení (zem)', 'zem'], [10, 'nRESET', 'reset cílového procesoru', 'rid']
        ]) }
      ],
      pozn: ['Pro SWD stačí čtyři vodiče: VTref, SWDIO, SWCLK a GND (plus nRESET, když se procesor nechce ozvat).']
    },
    {
      id: 'ftdi', nazev: 'Sériový převodník (FTDI 6 vývodů)', kat: 'desky', alias: ['ftdi', 'uart', 'usb ttl', 'ttl-232r', 'převodník usb', 'sériová linka', 'ch340', 'cp2102'],
      popis: 'Šestivývodová lišta převodníků USB–UART (kabel FTDI TTL-232R) a desek, které se jimi programují.',
      pohled: 'Zásuvka kabelu, vývod 1 je u černého vodiče.',
      tvar: K.lista1([1, 2, 3, 4, 5, 6]),
      varianty: [{ id: 'ttl', nazev: 'TTL-232R', piny: piny([
        [1, 'GND', 'zem', 'zem', 'černá'], [2, 'CTS', 'povolení vysílat (vstup převodníku)', 'rid', 'hnědá'], [3, 'VCC', 'napájení 5 V nebo 3,3 V podle typu', 'nap', 'červená'],
        [4, 'TXD', 'vysílání převodníku → RX desky', 'data', 'oranžová'], [5, 'RXD', 'příjem převodníku ← TX desky', 'data', 'žlutá'],
        [6, 'RTS', 'výzva k vysílání; moduly „FTDI Basic“ tu mají DTR pro automatický reset Arduina', 'rid', 'zelená']
      ]) }],
      pozn: [
        'TX jedné strany patří na RX druhé a naopak.',
        'Ověřte napětí logiky: převodník 5 V může poškodit desku 3,3 V (ESP8266, ESP32).'
      ]
    },
    {
      id: 'i2c-konektory', nazev: 'Qwiic / STEMMA QT a Grove', kat: 'desky', alias: ['qwiic', 'stemma', 'grove', 'i2c', 'jst sh', 'senzor'],
      popis: 'Čtyřvodičové konektory pro senzory na sběrnici I²C: Qwiic / STEMMA QT (JST SH 1 mm) a Grove (2 mm).',
      pohled: 'Pořadí vodičů v konektoru kabelu.',
      tvar: K.lista1([1, 2, 3, 4]),
      varianty: [
        { id: 'qwiic', nazev: 'Qwiic / STEMMA QT', piny: piny([
          [1, 'GND', 'zem', 'zem', 'černá'], [2, '3,3 V', 'napájení', 'nap', 'červená'], [3, 'SDA', 'I²C data', 'data', 'modrá'], [4, 'SCL', 'I²C hodiny', 'hod', 'žlutá']
        ]) },
        { id: 'grove', nazev: 'Grove (I²C)', piny: piny([
          [1, 'SCL', 'I²C hodiny (u jiných modulů signál 1)', 'hod', 'žlutá'], [2, 'SDA', 'I²C data (signál 2)', 'data', 'bílá'],
          [3, 'VCC', 'napájení 3,3 V nebo 5 V podle desky', 'nap', 'červená'], [4, 'GND', 'zem', 'zem', 'černá']
        ]) }
      ]
    },
    {
      id: 'servo', nazev: 'Modelářské servo', kat: 'desky', alias: ['servo', 'rc', 'futaba', 'jr', 'pwm servo', 'regulátor', 'esc'],
      popis: 'Třívodičový konektor serv a regulátorů (rozteč 2,54 mm).',
      pohled: 'Pořadí vodičů v konektoru; napájení je vždy uprostřed, takže otočení konektoru servo nezničí.',
      tvar: K.lista1([1, 2, 3]),
      varianty: [{ id: 'servo', nazev: 'Servo', piny: piny([
        [1, 'GND', 'zem', 'zem', 'hnědá nebo černá'], [2, '+V', 'napájení, obvykle 4,8–6 V', 'nap', 'červená'],
        [3, 'Signál', 'řídicí impulz 1–2 ms každých 20 ms', 'rid', 'oranžová, žlutá nebo bílá']
      ]) }],
      pozn: ['Serva napájejte ze zvláštního zdroje, ne z vývodu 5 V mikrokontroléru – při rozběhu berou i přes 1 A.']
    },

    {
      id: 'sd', nazev: 'Karta SD a microSD', kat: 'desky', alias: ['sd karta', 'microsd', 'sdhc', 'spi karta', 'paměťová karta', 'čtečka sd'],
      popis: 'Kontakty paměťových karet a jejich význam v režimu SD i v jednodušším režimu SPI, který používají mikrokontroléry.',
      pohled: 'Karta SD ze strany kontaktů, zkosený roh vlevo nahoře. V závorce je význam v režimu SPI.',
      tvar: SD,
      varianty: [
        { id: 'sd', nazev: 'SD (9 kontaktů)', piny: piny([
          [1, 'CD / DAT3 (CS)', 'detekce karty a data 3; v SPI výběr karty', 'rid'], [2, 'CMD (MOSI)', 'příkazy; v SPI data do karty', 'data'],
          [3, 'VSS', 'zem', 'zem'], [4, 'VDD', 'napájení 3,3 V', 'nap'], [5, 'CLK (SCK)', 'hodiny', 'hod'], [6, 'VSS', 'zem', 'zem'],
          [7, 'DAT0 (MISO)', 'data 0; v SPI data z karty', 'data'], [8, 'DAT1', 'data 1; v SPI nevyužito', 'data'], [9, 'DAT2', 'data 2; v SPI nevyužito', 'data']
        ]) },
        { id: 'micro', nazev: 'microSD (8 kontaktů)', tvar: K.lista1(cisla(1, 8)),
          pohled: 'Pořadí kontaktů v řadě (schéma). V závorce je význam v režimu SPI.',
          piny: piny([
            [1, 'DAT2', 'data 2; v SPI nevyužito', 'data'], [2, 'CD / DAT3 (CS)', 'detekce karty a data 3; v SPI výběr karty', 'rid'],
            [3, 'CMD (MOSI)', 'příkazy; v SPI data do karty', 'data'], [4, 'VDD', 'napájení 3,3 V', 'nap'], [5, 'CLK (SCK)', 'hodiny', 'hod'],
            [6, 'VSS', 'zem', 'zem'], [7, 'DAT0 (MISO)', 'data 0; v SPI data z karty', 'data'], [8, 'DAT1', 'data 1; v SPI nevyužito', 'data']
          ]) }
      ],
      pozn: [
        'Karta pracuje s 3,3 V – k pětivoltovému mikrokontroléru jen přes převodník úrovní (moduly čteček ho obvykle mají).',
        'V režimu SPI mají nevyužité datové vývody zůstat přes odpor připojené k napájení.'
      ]
    },

    /* ================= AUTO ================= */
    {
      id: 'obd2', nazev: 'OBD-II (diagnostika)', kat: 'auto', alias: ['obd', 'obd2', 'eobd', 'diagnostika', 'elm327', 'can auto', 'k-line', 'j1962'],
      popis: 'Diagnostická zásuvka aut (SAE J1962), povinná v EU u benzinových aut od 2001 a naftových od 2004.',
      pohled: 'Zásuvka ve voze zepředu, širší strana nahoře: horní řada 1–8, dolní řada 9–16.',
      protikus: 'Zástrčka diagnostiky zepředu, širší strana nahoře.',
      tvar: OBD,
      varianty: [{ id: 'j1962', nazev: 'SAE J1962', piny: piny([
        [1, 'výrobce', 'podle výrobce vozu', 'jine'], [2, 'J1850 Bus+', 'sběrnice SAE J1850 (starší americké vozy)', 'data'],
        [3, 'výrobce', 'podle výrobce vozu', 'jine'], [4, 'CGND', 'kostra vozu', 'zem'], [5, 'SGND', 'signálová zem', 'zem'],
        [6, 'CAN-H', 'CAN, vysoká úroveň (ISO 15765-4)', 'data'], [7, 'K-Line', 'ISO 9141-2 / ISO 14230 (KWP2000)', 'data'],
        [8, 'výrobce', 'podle výrobce vozu', 'jine'], [9, 'výrobce', 'podle výrobce vozu', 'jine'],
        [10, 'J1850 Bus−', 'sběrnice SAE J1850', 'data'], [11, 'výrobce', 'podle výrobce vozu', 'jine'],
        [12, 'výrobce', 'podle výrobce vozu', 'jine'], [13, 'výrobce', 'podle výrobce vozu', 'jine'],
        [14, 'CAN-L', 'CAN, nízká úroveň (ISO 15765-4)', 'data'], [15, 'L-Line', 'ISO 9141-2 / ISO 14230 (volitelná)', 'data'],
        [16, '+12 V', 'trvalé napájení z baterie', 'nap']
      ]) }],
      pozn: ['Vývod 16 je pod napětím i při vypnutém zapalování – trvale zasunutý adaptér vybíjí baterii.']
    },
    {
      id: 'prives7', nazev: 'Zásuvka přívěsu 7 pólů', kat: 'auto', alias: ['přívěs', 'vozík', 'tažné zařízení', 'iso 1724', '12n', 'sedmipólová', 'zásuvka tažného'],
      popis: 'Sedmipólová zásuvka osvětlení přívěsu podle ISO 1724 (12 V).',
      pohled: 'Zásuvka na autě zepředu (pohled na kontakty), zářez dole.',
      protikus: 'Zástrčka přívěsu zepředu (pohled na kontakty), výstupek dole.',
      tvar: PRIVES7,
      varianty: [{ id: 'iso1724', nazev: 'ISO 1724', piny: piny([
        [1, 'L', 'levé směrové světlo', 'jine', 'žlutá'], [2, '54G', 'zadní mlhové světlo', 'jine', 'modrá'],
        [3, '31', 'kostra (zem)', 'zem', 'bílá'], [4, 'R', 'pravé směrové světlo', 'jine', 'zelená'],
        [5, '58R', 'pravé obrysové světlo a osvětlení značky', 'jine', 'hnědá'], [6, '54', 'brzdová světla', 'jine', 'červená'],
        [7, '58L', 'levé obrysové světlo', 'jine', 'černá']
      ]) }],
      pozn: [
        'Čísla vývodů jsou vylisovaná u svorek uvnitř zásuvky i zástrčky – při zapojování se řiďte jimi.',
        'Zemnicí vodič (3) má mít průřez 2,5 mm², ostatní 1,5 mm².'
      ]
    },
    {
      id: 'prives13', nazev: 'Zásuvka přívěsu 13 pólů', kat: 'auto', alias: ['přívěs', 'karavan', 'tažné zařízení', 'iso 11446', 'jaeger', 'třináctipólová', 'couvací světlo'],
      popis: 'Třináctipólová zásuvka podle ISO 11446 (12 V) – navíc couvací světlo a napájení karavanu.',
      pohled: 'Zásuvka na autě zepředu (pohled na kontakty), zářez dole.',
      protikus: 'Zástrčka přívěsu zepředu (pohled na kontakty), výstupek dole.',
      tvar: PRIVES13,
      varianty: [{ id: 'iso11446', nazev: 'ISO 11446', piny: piny([
        [1, 'L', 'levé směrové světlo', 'jine', 'žlutá'], [2, '54G', 'zadní mlhové světlo', 'jine', 'modrá'],
        [3, '31', 'zem pro vývody 1–8', 'zem', 'bílá'], [4, 'R', 'pravé směrové světlo', 'jine', 'zelená'],
        [5, '58R', 'pravé obrysové světlo a osvětlení značky', 'jine', 'hnědá'], [6, '54', 'brzdová světla', 'jine', 'červená'],
        [7, '58L', 'levé obrysové světlo', 'jine', 'černá'], [8, 'couvání', 'couvací světla', 'jine', 'růžová'],
        [9, '30', 'trvalé napájení +12 V', 'nap', 'oranžová'], [10, '15', 'napájení +12 V při zapnutém zapalování (lednice)', 'nap', 'šedá'],
        [11, '31', 'zem pro vývod 10', 'zem', 'bílá/černá'], [12, '—', 'rezervováno', 'nc', 'světle šedá'],
        [13, '31', 'zem pro vývod 9', 'zem', 'bílá/červená']
      ]) }],
      pozn: [
        'Čísla vývodů jsou vylisovaná u svorek – při zapojování se řiďte jimi.',
        'Vývody 1–7 odpovídají sedmipólové zásuvce, proto stačí pasivní redukce 13 → 7.',
        'Tři zemnicí vodiče (3, 11, 13) se na straně přívěsu nesmí spojit.'
      ]
    },
    {
      id: 'autoradio', nazev: 'Autorádio ISO 10487', kat: 'auto', alias: ['autorádio', 'iso konektor', 'rádio do auta', 'reproduktory auto', 'acc', 'kostka iso'],
      popis: 'Dva osmipólové bloky autorádia: A (napájení) a B (reproduktory).',
      pohled: 'Pohled na kolíky na zadní straně rádia (stejně jako na drátovou stranu zásuvky kabeláže). Nahoře blok B, dole blok A.',
      tvar: ISO_RADIO,
      varianty: [{ id: 'iso', nazev: 'ISO 10487', piny: piny([
        ['A1', 'SCV', 'signál rychlosti (hlasitost podle rychlosti)', 'jine'], ['A2', 'MUTE', 'ztlumení při telefonování', 'rid'], ['A3', '—', 'nezapojeno', 'nc'],
        ['A4', '+12 V trvale', 'napájení z baterie – paměť stanic', 'nap', 'žlutá'], ['A5', 'ANT', 'výstup pro motorovou anténu nebo zesilovač', 'rid', 'modrá'],
        ['A6', 'ILL', 'osvětlení (stmívání s palubní deskou)', 'jine', 'oranžová'], ['A7', '+12 V spínané', 'napájení přes zapalování (ACC)', 'nap', 'červená'],
        ['A8', 'GND', 'kostra', 'zem', 'černá'],
        ['B1', 'RR+', 'pravý zadní +', 'audio', 'fialová'], ['B2', 'RR−', 'pravý zadní −', 'audio', 'fialová/černá'],
        ['B3', 'RF+', 'pravý přední +', 'audio', 'šedá'], ['B4', 'RF−', 'pravý přední −', 'audio', 'šedá/černá'],
        ['B5', 'LF+', 'levý přední +', 'audio', 'bílá'], ['B6', 'LF−', 'levý přední −', 'audio', 'bílá/černá'],
        ['B7', 'LR+', 'levý zadní +', 'audio', 'zelená'], ['B8', 'LR−', 'levý zadní −', 'audio', 'zelená/černá']
      ]) }],
      pozn: [
        'Vozy koncernu VW a některé další mají prohozené vývody A4 a A7 – rádio pak po vypnutí zapalování zapomíná stanice. Kabeláže rádií proto mívají rozpojitelné propojky žlutého a červeného vodiče.',
        'Barvy vodičů platí pro kabeláž rádia, ne pro kabeláž vozu.'
      ]
    },

    /* ================= NAPÁJENÍ ================= */
    {
      id: 'zasuvka-230', nazev: 'Zásuvka 230 V (typ E)', kat: 'nap', alias: ['zásuvka', '230 v', 'fáze', 'nulák', 'ochranný kolík', 'typ e', 'schuko', 'síťová zásuvka', 'barvy vodičů 230'],
      popis: 'Domovní zásuvka používaná v Česku, na Slovensku, v Polsku, Francii a Belgii.',
      pohled: 'Zásuvka zepředu, ochranný kolík nahoře.',
      tvar: ZASUVKA_E,
      varianty: [{ id: 'csn', nazev: 'Zapojení podle ČSN 33 2180', piny: piny([
        ['PE', 'PE', 'ochranný vodič (kolík)', 'zem', 'zelenožlutá'],
        ['L', 'L', 'fázový vodič – při kolíku nahoře vlevo', 'nap', 'hnědá nebo černá'],
        ['N', 'N', 'střední (nulový) vodič – vpravo', 'jine', 'modrá']
      ]) }],
      pozn: [
        'Na zařízení 230 V smí pracovat jen osoba s elektrotechnickou kvalifikací. Stránka je přehled, ne návod k zásahu do instalace.',
        'Německá zásuvka Schuko (typ F) nemá kolík, vidlice jde zasunout oběma směry – poloha fáze u ní není určena.',
        'Starší instalace mohou mít jiné barvy (fáze černá, střední vodič světle modrý, v nejstarších rozvodech jinak).'
      ]
    },
    {
      id: 'soudek', nazev: 'Napájecí souosý konektor (DC)', kat: 'nap', alias: ['dc jack', 'barrel', 'souosý', 'napájecí konektor', 'adaptér', '5,5/2,1', '5,5/2,5', 'polarita adaptéru'],
      popis: 'Kulatý konektor síťových adaptérů. Nejčastější rozměry jsou 5,5/2,1 mm a 5,5/2,5 mm (vnější/vnitřní průměr).',
      pohled: 'Zástrčka zepředu: S = střed (dutinka), P = plášť.',
      tvar: SOUDEK,
      varianty: [
        { id: 'plus', nazev: 'Plus na středu (obvyklé)', piny: piny([['S', '+', 'kladný pól na středu', 'nap'], ['P', '−', 'záporný pól na plášti', 'zem']]) },
        { id: 'minus', nazev: 'Minus na středu', piny: piny([['S', '−', 'záporný pól na středu', 'zem'], ['P', '+', 'kladný pól na plášti', 'nap']]),
          pozn: ['Časté u kytarových efektů a staršího japonského zboží.'] }
      ],
      pozn: [
        'Polaritu ukazuje značka na adaptéru i spotřebiči: kroužek s tečkou spojený se znaménkem + nebo −.',
        'Zástrčka 5,5/2,1 mm nejde nasadit na silnější kolík zásuvky 5,5/2,5 mm; opačná kombinace zasunout jde, ale má vůli a špatný kontakt.'
      ]
    }
  ];

  var API = { KATEGORIE: KATEGORIE, TYPY: TYPY, KONEKTORY: KONEKTORY, BARVY: BARVY, barvaVodice: barvaVodice };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.PINOUTY = API;
})(typeof window !== 'undefined' ? window : globalThis);
