/* Pinouty konektorů – kresba do SVG.
   Čisté funkce bez DOM (běží i v node): stavebnice rozložení vývodů a převod
   konektoru na řetězec SVG. Rozměry jsou v bezrozměrných jednotkách kresby.

   Tvar konektoru:
     { w, h,
       obrys: [ {o:'obd',x,y,w,h,r,tr}, {o:'kruh',cx,cy,r,tr}, {o:'cesta',d,tr}, {o:'text',x,y,t,kotva} ],
       piny:  [ {c:'1', x, y, tv:'kruh'|'obd', r | w,h, lp:'in'|'n'|'s'|'w'|'e', strana:'l'|'p'} ],
       okraj: šířka pruhu po stranách pro popisky signálů (jen když mají piny `strana`) }
   `tr` = třída čáry: telo (plast), dutina (otvor), kov (stínění), cara (jen linka). */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function z(n) { return Math.round(n * 100) / 100; }

  /* ---------- stavebnice rozložení ---------- */

  // řada vývodů: čísla zleva doprava, první střed v x0, rozteč krok
  function rada(cisla, x0, y, krok, dalsi) {
    return cisla.map(function (c, i) {
      var p = { c: String(c), x: x0 + i * krok, y: y };
      if (dalsi) for (var k in dalsi) p[k] = dalsi[k];
      return p;
    });
  }
  // čísla od–do (i sestupně), volitelně s předponou
  function cisla(od, po, predpona) {
    var v = [], krok = od <= po ? 1 : -1;
    for (var i = od; i !== po + krok; i += krok) v.push((predpona || '') + i);
    return v;
  }
  // vývody na kružnici: pole [číslo, úhel ve stupních]; 0° = nahoře, kladně po směru hodin
  function kruh(seznam, cx, cy, r, dalsi) {
    return seznam.map(function (s) {
      var a = s[1] * Math.PI / 180, rr = s.length > 2 ? s[2] : r;
      var p = { c: String(s[0]), x: z(cx + rr * Math.sin(a)), y: z(cy - rr * Math.cos(a)) };
      if (dalsi) for (var k in dalsi) p[k] = dalsi[k];
      return p;
    });
  }
  // svislá lišta 2×N s popisky po stranách: levý sloupec = `leve`, pravý = `prave` (shora dolů)
  function lista2(leve, prave, volby) {
    volby = volby || {};
    var krok = volby.krok || 26, okraj = volby.okraj == null ? 150 : volby.okraj, tv = volby.tv || 'obd';
    var sp = volby.siroky ? 46 : 22;                       // šířka plošky (široká unese popisek místo čísla)
    var n = Math.max(leve.length, prave.length), w = 2 * sp + 40, h = n * krok + 18, piny = [];
    function pin(c, x, y, strana) {
      var p = { c: String(Array.isArray(c) ? c[0] : c), x: x, y: y, tv: tv, strana: strana };
      if (Array.isArray(c)) p.n = String(c[1]);
      if (tv === 'obd') { p.w = sp; p.h = 20; } else p.r = 10.5;
      return p;
    }
    leve.forEach(function (c, i) { if (c != null) piny.push(pin(c, 14 + sp / 2, 9 + krok / 2 + i * krok, 'l')); });
    prave.forEach(function (c, i) { if (c != null) piny.push(pin(c, w - 14 - sp / 2, 9 + krok / 2 + i * krok, 'p')); });
    return { w: w, h: h, okraj: okraj, obrys: [{ o: 'obd', x: 4, y: 4, w: w - 8, h: h - 8, r: 5, tr: 'telo' }].concat(volby.obrys || []), piny: piny };
  }
  // svislá lišta 1×N s popisky vpravo
  function lista1(seznam, volby) {
    volby = volby || {};
    var krok = volby.krok || 26, okraj = volby.okraj == null ? 170 : volby.okraj, tv = volby.tv || 'obd';
    var w = 50, h = seznam.length * krok + 18;
    var piny = seznam.map(function (c, i) {
      var p = { c: String(c), x: 25, y: 9 + krok / 2 + i * krok, tv: tv, strana: 'p' };
      if (tv === 'obd') { p.w = 24; p.h = 20; } else p.r = 10.5;
      return p;
    });
    return { w: w, h: h, okraj: okraj, jenVpravo: true, obrys: [{ o: 'obd', x: 4, y: 4, w: w - 8, h: h - 8, r: 5, tr: 'telo' }].concat(volby.obrys || []), piny: piny };
  }
  // obrys D-sub: širší nahoře
  function obrysD(w, h) {
    var s = 14, r = 10;   // zkosení boků a zaoblení
    return 'M' + (4 + r) + ',4 H' + (w - 4 - r) + ' Q' + (w - 4) + ',4 ' + (w - 4 - 2) + ',' + (4 + r) +
      ' L' + (w - 4 - s) + ',' + (h - 4 - r) + ' Q' + (w - 4 - s - 3) + ',' + (h - 4) + ' ' + (w - 4 - s - r - 2) + ',' + (h - 4) +
      ' H' + (4 + s + r + 2) + ' Q' + (4 + s + 3) + ',' + (h - 4) + ' ' + (4 + s) + ',' + (h - 4 - r) +
      ' L' + (4 + 2) + ',' + (4 + r) + ' Q4,4 ' + (4 + r) + ',4 Z';
  }
  // D-sub: řady čísel shora dolů (zleva doprava), každá další řada posunutá o půl rozteče
  function dsub(rady, volby) {
    volby = volby || {};
    var krok = volby.krok || 30, radek = volby.radek || 30, max = 0;
    rady.forEach(function (r) { max = Math.max(max, r.length); });
    var w = (max - 1) * krok + 92, h = (rady.length - 1) * radek + 62, piny = [];
    rady.forEach(function (r, i) {
      var x0 = (w - (r.length - 1) * krok) / 2;
      piny = piny.concat(rada(r, x0, 31 + i * radek, krok, { tv: 'kruh', r: volby.r || 11 }));
    });
    return { w: w, h: h, obrys: [{ o: 'cesta', d: obrysD(w, h), tr: 'kov' }], piny: piny };
  }

  /* ---------- kresba ---------- */

  var DELKA_POPISKU = 24;   // delší název signálu se u lišt zkrátí (celý je v tabulce)

  function zrcadliTvar(t) {
    var w = t.w, v = { w: w, h: t.h, okraj: t.okraj, jenVpravo: t.jenVpravo, zrcadleno: true };
    v.obrys = t.obrys;      // geometrie se zrcadlí transformací skupiny, texty zvlášť
    v.piny = t.piny.map(function (p) {
      var q = {};
      for (var k in p) q[k] = p[k];
      q.x = w - p.x;
      if (p.pod && p.pod.o === 'kruh') { q.pod = { o: 'kruh', cx: w - p.pod.cx, cy: p.pod.cy, r: p.pod.r, tr: p.pod.tr }; }
      if (p.lp === 'w') q.lp = 'e'; else if (p.lp === 'e') q.lp = 'w';
      if (!t.jenVpravo) { if (p.strana === 'l') q.strana = 'p'; else if (p.strana === 'p') q.strana = 'l'; }
      return q;
    });
    return v;
  }

  function tvarPrvku(o) {
    var tr = ' class="o-' + (o.tr || 'cara') + '"';
    if (o.o === 'obd') return '<rect' + tr + ' x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '"' + (o.r ? ' rx="' + o.r + '"' : '') + '/>';
    if (o.o === 'kruh') return '<circle' + tr + ' cx="' + o.cx + '" cy="' + o.cy + '" r="' + o.r + '"/>';
    if (o.o === 'cesta') return '<path' + tr + ' d="' + o.d + '"/>';
    return '';
  }

  function zkrat(s) { return s.length > DELKA_POPISKU ? s.slice(0, DELKA_POPISKU - 1) + '…' : s; }

  /* SVG konektoru.
     kon = záznam konektoru, piny = { číslo: {s, p, t, d} } zvolené varianty,
     volby = { zrcadlit, vybrany, styl (CSS vložené do <style>), barvaVodice(nazev) → [barva, barva2|null],
               preloz(text) – překlad názvu signálu a popisu (zkracuje se až přeložený text) } */
  function svg(kon, piny, volby) {
    volby = volby || {};
    var t = volby.tvar || kon.tvar, preloz = volby.preloz || function (x) { return x; };
    if (volby.zrcadlit) t = zrcadliTvar(t);
    var okraj = t.okraj || 0, levy = t.jenVpravo ? 0 : okraj, x0 = -levy - 6, sirka = t.w + levy + okraj + 12;
    var v = [];
    v.push('<svg xmlns="http://www.w3.org/2000/svg" class="pin-svg" viewBox="' + x0 + ' -6 ' + sirka + ' ' + (t.h + 12) + '" width="' + sirka + '" height="' + (t.h + 12) + '" role="group" aria-label="' + esc(volby.popis || kon.nazev) + '">');
    if (volby.styl) v.push('<style>' + volby.styl + '</style>');
    v.push('<g class="obrys"' + (t.zrcadleno ? ' transform="translate(' + t.w + ',0) scale(-1,1)"' : '') + '>');
    t.obrys.forEach(function (o) { if (o.o !== 'text') v.push(tvarPrvku(o)); });
    v.push('</g>');
    t.obrys.forEach(function (o) {
      if (o.o !== 'text') return;
      var x = t.zrcadleno ? t.w - o.x : o.x, kotva = o.kotva || 'middle';
      if (t.zrcadleno && kotva !== 'middle') kotva = kotva === 'start' ? 'end' : 'start';
      v.push('<text class="o-text" x="' + x + '" y="' + o.y + '" text-anchor="' + kotva + '" data-i18n="ne">' + esc(preloz(o.t)) + '</text>');
    });
    t.piny.forEach(function (p) {
      var info = piny[p.c] || { s: '', t: 'nc' }, typ = info.t || 'jine';
      var tr = 'pin t-' + typ + (volby.vybrany === p.c ? ' vyb' : '');
      var signal = info.s ? preloz(info.s) : '', napis = p.n || p.c, titulek = napis + (signal && signal !== napis ? ' – ' + signal : '');
      if (p.pod) v.push(tvarPrvku(p.pod));     // podklad pod vývodem (např. izolace kolem středu)
      v.push('<g class="' + tr + '" data-c="' + esc(p.c) + '" tabindex="0" role="button" aria-label="' + esc(titulek) + '">');
      v.push('<title>' + esc(titulek + (info.p ? ': ' + preloz(info.p) : '')) + '</title>');
      if (p.tv === 'obd') v.push('<rect class="pin-t" x="' + z(p.x - p.w / 2) + '" y="' + z(p.y - p.h / 2) + '" width="' + p.w + '" height="' + p.h + '" rx="' + (p.rx == null ? 3 : p.rx) + '"/>');
      else v.push('<circle class="pin-t" cx="' + p.x + '" cy="' + p.y + '" r="' + (p.r || 11) + '"/>');
      // číslo vývodu: uvnitř, nebo vedle (u drobných plošek)
      var lp = p.lp || 'in', tx = p.x, ty = p.y, kotva = 'middle', trc = 'pin-c';
      var pulW = p.tv === 'obd' ? p.w / 2 : (p.r || 11), pulH = p.tv === 'obd' ? p.h / 2 : (p.r || 11);
      if (lp === 'n') { ty = p.y - pulH - 5; trc = 'pin-c ven'; }
      else if (lp === 's') { ty = p.y + pulH + 13; trc = 'pin-c ven'; }
      else if (lp === 'w') { tx = p.x - pulW - 5; kotva = 'end'; ty = p.y + 4; trc = 'pin-c ven'; }
      else if (lp === 'e') { tx = p.x + pulW + 5; kotva = 'start'; ty = p.y + 4; trc = 'pin-c ven'; }
      else ty = p.y + 4 + (p.posunY || 0);
      var uzky = (p.tv === 'obd' ? p.w : 2 * (p.r || 11)) < 30;
      var pismo = uzky && napis.length >= 3 ? ' style="font-size:' + (napis.length >= 4 ? 7 : 8.5) + 'px"' : '';
      v.push('<text class="' + trc + '" x="' + z(tx) + '" y="' + z(ty) + '" text-anchor="' + kotva + '"' + (lp === 'in' ? pismo : (napis.length >= 3 ? ' style="font-size:9px"' : '')) + '>' + esc(napis) + '</text>');
      // popisek signálu po straně lišty
      if (p.strana && signal && signal !== napis) {
        var vlevo = p.strana === 'l', lx = vlevo ? -3 : t.w + 3;      // popisky stojí vně těla konektoru
        if (info.d && volby.barvaVodice) {
          var b = volby.barvaVodice(info.d), sx = vlevo ? lx - 12 : lx;
          v.push('<rect class="vodic" x="' + z(sx) + '" y="' + z(p.y - 6) + '" width="12" height="12" rx="2" fill="' + b[0] + '"/>');
          if (b[1]) v.push('<rect x="' + z(sx + 6) + '" y="' + z(p.y - 6) + '" width="6" height="12" fill="' + b[1] + '"/>');
          lx += vlevo ? -17 : 17;
        }
        v.push('<text class="pin-s" x="' + z(lx) + '" y="' + z(p.y + 4) + '" text-anchor="' + (vlevo ? 'end' : 'start') + '" data-i18n="ne">' + esc(zkrat(signal)) + '</text>');
      }
      v.push('</g>');
    });
    v.push('</svg>');
    return v.join('');
  }

  var API = { svg: svg, esc: esc, rada: rada, cisla: cisla, kruh: kruh, lista1: lista1, lista2: lista2, dsub: dsub, obrysD: obrysD, zrcadliTvar: zrcadliTvar, DELKA_POPISKU: DELKA_POPISKU };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.PINKRESBA = API;
})(typeof window !== 'undefined' ? window : globalThis);
