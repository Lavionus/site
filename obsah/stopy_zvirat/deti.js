/* ============================================================
   stopy_zvirat/deti.js – pracovní listy pro děti na A4 (přes papir2d/vystup.js), poslední arch = řešení
   listy(druh listu, {cislo, tezke, reseni}) → [arch]     druhy listů: spoj | zmer | vybarvi | kdo | lovec | pexeso
   cislo = číslo zadání (stejné číslo dá vždy stejný list), tezke = i méně známá zvířata.
   Stopy jsou tytéž kresby jako v atlasu, nic se nekreslí od ruky ani negeneruje.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const D = uzel ? require('./druhy.js') : window.STOPY_DRUHY, J = uzel ? require('./jadro.js') : window.STOPY_JADRO, K = uzel ? require('./kresby.js') : window.STOPY_KRESBY, L = uzel ? require('./listy.js') : window.STOPY_LISTY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const tr = s => (!uzel && typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const W = 210, H = 297, KR = 14, SEDA = '#666666';
  const LISTY = [['spoj', 'Čí je to stopa? (spojovačka)'], ['zmer', 'Změř stopu pravítkem'], ['vybarvi', 'Obtáhni a vybarvi'], ['kdo', 'Kdo tudy šel?'], ['lovec', 'Lovec stop (na výlet)'], ['pexeso', 'Pexeso stop']];
  const SNADNE = ['srnec', 'prase', 'liska', 'pes', 'kocka_domaci', 'zajic', 'jezek', 'veverka', 'kachna', 'vrana', 'bazant', 'kun', 'skot', 'jezevec', 'volavka', 'myval'];
  const TEZKE = SNADNE.concat(['jelen', 'vlk', 'rys', 'medved', 'vydra', 'kuna_skalni', 'bobr', 'ondatra', 'labut', 'tetrev', 'vyr', 'muflon', 'kralik', 'potkan']);
  /** Krátká vodítka pro děti; každé platí podle údajů v atlasu a k jiné stopě na stejném listu nesedí. */
  const VODITKO = {
    srnec: 'dvě úzká špičatá kopýtka', prase: 'dvě kopýtka a za nimi dvě malé tečky', liska: 'čtyři prsty, drápky, štíhlá tlapka', pes: 'čtyři prsty, drápky, velký polštářek', kocka_domaci: 'kulatá tlapka bez drápků', zajic: 'chlupatá tlapka bez polštářku', jezek: 'malá ručička s pěti prsty', veverka: 'vpředu čtyři dlouhé prstíky',
    kachna: 'tři prsty spojené blánou', vrana: 'tři prsty dopředu, jeden dlouhý dozadu', bazant: 'tři silné prsty do široka', kun: 'jedno velké kulaté kopyto', skot: 'dvě široká oblá kopýtka', jezevec: 'pět prstů v řadě a dlouhé drápy', volavka: 'čtyři dlouhé tenké prsty', myval: 'velká ručička s pěti dlouhými prsty',
    jelen: 'dvě velká oválná kopýtka', vlk: 'velká protáhlá tlapa s drápy', rys: 'velká kulatá tlapa bez drápů', medved: 'pět prstů a široká tlapa', vydra: 'pět prstů do vějíře', kuna_skalni: 'malá tlapka s pěti prsty v oblouku', bobr: 'zadní noha s velkou blánou', ondatra: 'malá packa se čtyřmi prsty', labut: 'obrovská noha s blánou', tetrev: 'velké prsty a krátký zadní', vyr: 'dva prsty dopředu, dva dozadu', muflon: 'kopýtka vpředu rozevřená', kralik: 'malá chlupatá tlapka', potkan: 'malá hvězdička ze čtyř prstů',
  };
  // stopy, které by si dítě na jednom listu spletlo, se nepotkají
  const NESPOLU = [['liska', 'pes', 'vlk'], ['kocka_domaci', 'rys'], ['zajic', 'kralik'], ['srnec', 'muflon', 'jelen'], ['skot', 'jelen'], ['kachna', 'labut'], ['bazant', 'tetrev'], ['vrana', 'volavka'], ['kuna_skalni', 'vydra', 'jezevec'], ['jezek', 'potkan', 'veverka', 'ondatra', 'myval', 'bobr'], ['medved', 'jezevec']];
  const nahoda = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const michej = (A, r) => { A = A.slice(); for (let i = A.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [A[i], A[j]] = [A[j], A[i]]; } return A; };
  function vyber(o, n, r, smi = () => true) {
    const V = []; for (const id of michej(o.tezke ? TEZKE : SNADNE, r)) { const d = D.najdi(id); if (V.length < n && smi(d) && !NESPOLU.some(g => g.includes(id) && V.some(x => g.includes(x.id)))) V.push(d); }
    return V;
  }
  /** U bobra je pro děti poznávací znamení zadní noha s blánou. */
  const noha = d => d.id === 'bobr' ? 'z' : 'p';
  const stopa = (d, n = noha(d)) => K.stopa(d, n, 'L', { pasparky: d.paspark ? undefined : false });
  /** Kresba do rámečku (střed x, y; nejvýš w × h mm). obrys = jen čáry k vybarvení. */
  function vloz(st, x, y, w, h, o = {}) {
    const b = st.obal, k = o.k || Math.min(w / b.w, h / b.h), PO = { srst: 0, blana: 1, plocha: 2, pasparek: 3, sparek: 3, mozol: 4, prst: 4, patka: 5, drap: 6 };
    const T = B => B.map(([a, c]) => [x + (a - b.x - b.w / 2) * k, y + (c - b.y - b.h / 2) * k]), S = st.prvky.slice().sort((p, q) => PO[p.typ] - PO[q.typ]);
    if (!o.obrys) return L.otisk({ prvky: S.map(p => Object.assign({}, p, { body: T(p.body) })) }, 0, 0);
    return S.filter(p => p.typ !== 'patka').map(p => P.tisk(P.lomena(T(p.body), true), { vypln: '#ffffff', sila: 0.35, barva: p.typ === 'srst' || p.typ === 'blana' ? '#999999' : '#222222' }));
  }
  function arch(nadpis, uvod, cislo) {
    const a = P.arch('A4', false, nadpis); a.prvky.push(P.text(KR, 19, nadpis, 7.5, { tucne: true })); let y = 26;
    if (uvod) { const u = L.odstavec(KR, 27, uvod, W - 2 * KR, 3.9); a.prvky.push(...u.prvky); y = u.y + 3; }
    a.prvky.push(P.text(W - KR, H - 9, `${tr('zadání')} ${cislo}`, 2.6, { kotva: 'end', uziv: true, barva: SEDA }), P.text(KR, H - 9, 'Stopy zvířat', 2.6, { barva: SEDA })); return { a, y };
  }
  const podpis = (a, x, y) => a.prvky.push(P.text(x, y, 'Jméno:', 3.6), P.tisk(P.usecka(x + 14, y + 0.6, x + 62, y + 0.6), { sila: 0.2 }));
  const linka = (a, x, y, w) => a.prvky.push(P.tisk(P.usecka(x, y, x + w, y), { sila: 0.25, barva: '#555555' }));
  const krouzek = (a, x, y, r = 1.6) => a.prvky.push(P.tisk(P.kruh(x, y, r), { sila: 0.3, barva: '#222222' }));
  const ctverec = (a, x, y, s = 5) => a.prvky.push(P.tisk(P.obdelnik(x, y, s, s), { sila: 0.3, barva: '#222222' }));
  /** Arch s řešením: řádky [popisek, text]. */
  function reseni(R, cislo) { const { a, y } = arch('Řešení pro dospělé', null, cislo); let yy = y + 6; for (const [n, t] of R) { const u = L.odstavec(KR + 12, yy, t, W - 2 * KR - 12, 3.8); a.prvky.push(P.text(KR, yy, n, 4, { tucne: true, uziv: true }), ...u.prvky); yy = Math.max(yy + 8.5, u.y + 3.5); } return a; }

  function spoj(o) {
    const r = nahoda(o.cislo), V = vyber(o, 6, r), pr = michej(V, r), { a, y } = arch('Čí je to stopa?', 'Spoj čarou každou stopu se zvířetem. Stopy nejsou nakreslené ve stejné velikosti, skutečná délka je napsaná pod nimi.', o.cislo), kr = (H - 22 - y - 8) / V.length;
    podpis(a, 134, 18);
    V.forEach((d, i) => { const yy = y + 8 + (i + 0.5) * kr; a.prvky.push(...vloz(stopa(d), KR + 20, yy - 3, 38, kr - 14), P.text(KR + 20, yy + kr / 2 - 4, `${J.cislo(d.kresba[noha(d)][0])} cm`, 3.2, { kotva: 'middle', uziv: true, barva: SEDA }), P.text(KR, yy - kr / 2 + 5, String(i + 1), 4, { tucne: true, uziv: true })); krouzek(a, KR + 45, yy); });
    pr.forEach((d, i) => { const yy = y + 8 + (i + 0.5) * kr; krouzek(a, 122, yy); a.prvky.push(P.text(128, yy - 0.5, jmeno(d), 5, { tucne: true, uziv: true }), ...L.odstavec(128, yy + 5, VODITKO[d.id], W - KR - 128, 3.5, { barva: '#444444' }).prvky); });
    return [a, reseni(V.map((d, i) => [String(i + 1), d.nazev]), o.cislo)];
  }
  /** Dětem stačí krátké jméno. */
  const JMENO = { srnec: 'srnec', prase: 'divoké prase', liska: 'liška', pes: 'pes', kocka_domaci: 'kočka', zajic: 'zajíc', jezek: 'ježek', veverka: 'veverka', kachna: 'kachna', vrana: 'vrána', bazant: 'bažant', kun: 'kůň', skot: 'kráva', jezevec: 'jezevec', volavka: 'volavka', myval: 'mýval', jelen: 'jelen', vlk: 'vlk', rys: 'rys', medved: 'medvěd', vydra: 'vydra', kuna_skalni: 'kuna', bobr: 'bobr', ondatra: 'ondatra', labut: 'labuť', tetrev: 'tetřev', vyr: 'výr', muflon: 'muflon', kralik: 'králík', potkan: 'potkan' };
  const jmeno = d => tr(JMENO[d.id] || d.nazev);

  function zmer(o) {
    const r = nahoda(o.cislo + 1000), V = vyber(o, 6, r, d => { const b = stopa(d).obal; return b.w < 80 && b.h < 78 && d.kresba[noha(d)][0] >= 2.5; }).sort((p, q) => stopa(p).obal.h - stopa(q).obal.h), { a, y } = arch('Změř stopu pravítkem', 'Stopy jsou ve skutečné velikosti. Změř délku od čárky k čárce a zapiš ji v centimetrech. Která stopa je nejdelší?', o.cislo);
    podpis(a, 134, 18); const vyska = R => Math.max(...R.map(d => stopa(d).obal.h)) + 23, misto = H - 36 - y; let radky = [V.slice(0, 2), V.slice(2, 4), V.slice(4, 6)]; if (radky.reduce((p, R) => p + vyska(R), 0) > misto) radky = radky.slice(0, 2);   // velké stopy: jen čtyři
    const RR = radky.map(vyska), mez = (misto - RR.reduce((p, q) => p + q, 0)) / radky.length; let yy = y + 2, c = 0;
    radky.forEach((R, i) => { R.forEach((d, j) => { const st = stopa(d), b = st.obal, x = KR + 10 + j * 92 + 36, cy = yy + 5 + b.h / 2, posX = x - b.x - b.w / 2, posY = cy - b.y - b.h / 2, M = st.mira; a.prvky.push(...L.otisk(st, posX, posY));
      const lx = x - b.w / 2 - 5, h0 = posY + M.y, h1 = h0 + M.h; a.prvky.push(P.tisk([...P.usecka(lx - 3, h0, posX + M.x + M.w / 2, h0), ...P.usecka(lx - 3, h1, posX + M.x + M.w / 2, h1)], { sila: 0.2, barva: '#777777', carka: '1 1' }), P.tisk(P.usecka(lx, h0, lx, h1), { sila: 0.3, barva: '#222222' }));
      const ty = yy + 5 + b.h + 9; a.prvky.push(P.text(KR + 10 + j * 92, ty, `${++c}. ${jmeno(d)}`, 4.2, { tucne: true, uziv: true })); linka(a, KR + 52 + j * 92, ty + 0.6, 20); a.prvky.push(P.text(KR + 74 + j * 92, ty, 'cm', 4, { uziv: true })); }); yy += RR[i] + Math.max(0, mez); });
    a.prvky.push(...P.meritko(KR, H - 17));
    return [a, reseni(radky.flat().map((d, i) => [String(i + 1), `${tr(d.nazev)}: ${J.cislo(d.kresba[noha(d)][0])} cm`]), o.cislo)];
  }

  function vybarvi(o) {
    const r = nahoda(o.cislo + 2000), V = vyber(o, 4, r), A = [];
    const { a, y } = arch('Obtáhni a vybarvi', 'Obtáhni stopu, vybarvi ji a odpověz na otázky.', o.cislo); podpis(a, 134, 18); const kw = (W - 2 * KR - 8) / 2, kh = (H - 20 - y - 8) / 2;
    V.forEach((d, i) => { const x = KR + (i % 2) * (kw + 8), yy = y + 2 + (i / 2 | 0) * (kh + 6); a.prvky.push(P.tisk(P.obdelnik(x, yy, kw, kh), { sila: 0.3, barva: '#888888' }), P.text(x + 5, yy + 9, jmeno(d), 5.5, { tucne: true, uziv: true }), ...vloz(stopa(d), x + kw / 2, yy + kh / 2 - 7, kw - 22, kh - 52, { obrys: true }));
      const t = yy + kh - 20; a.prvky.push(P.text(x + 5, t, d.tvar === 'kopyto' ? 'Kolik má kopýtek vedle sebe?' : 'Kolik má prstů?', 3.7)); linka(a, x + 60, t + 0.6, 16); a.prvky.push(P.text(x + 5, t + 8, d.tvar === 'kopyto' ? 'Je špičatá, nebo oblá?' : 'Vidíš drápky?', 3.7)); linka(a, x + 60, t + 8.6, 16); a.prvky.push(P.text(x + 5, t + 15.5, `${tr('Ve skutečnosti měří')} ${J.cislo(d.kresba[noha(d)][0])} cm.`, 3.2, { uziv: true, barva: SEDA })); });
    A.push(a); return A.concat(reseni(V.map(d => ['•', `${tr(d.nazev)}: ` + (d.tvar === 'kopyto' ? `${tr('kopýtek')} ${d.prsty.p}` : `${tr('prstů')} ${d.tvar === 'ptak' && d.palec === 'tecka' ? tr('3 a tečka po zadním') : d.prsty.p}, ${tr(d.drapy === 'ano' ? 'drápky ano' : 'drápky ne')}`)]), o.cislo));
  }

  function kdo(o) {
    const r = nahoda(o.cislo + 3000), V = vyber(o, 5, r, d => !['volavka', 'medved', 'bobr'].includes(d.id)), pr = michej(V, r), { a, y } = arch('Kdo tudy šel?', 'Zvířata šla zleva doprava. Podívej se, jak kladla nohy, a napiš ke každé dráze číslo zvířete.', o.cislo); podpis(a, 134, 18);
    let x = KR, yy = y + 4; pr.forEach((d, i) => { const t = `${i + 1} ${jmeno(d)}`, w = L.sirka(t, 4.4) + 9; if (x + w > W - KR) { x = KR; yy += 8; } a.prvky.push(P.text(x, yy, t, 4.4, { tucne: true, uziv: true })); x += w; });
    const kr = (H - 20 - yy - 8) / V.length;
    V.forEach((d, i) => {
      const t = J.draha(d, null, { cyklu: 3 }), dl = t.s1 - t.s0, h = kr - 19, m = Math.min((W - 2 * KR - 26) / dl, h / (2 * t.t)), cy = yy + 8 + i * kr + h / 2, st = { p: K.stopa(d, 'p', 'L', { pasparky: !!d.paspark }), z: d.kresba.z ? K.stopa(d, 'z', 'L') : null };
      a.prvky.push(P.tisk(P.obdelnik(KR, cy - h / 2 - 2, W - 2 * KR - 22, h + 4), { sila: 0.2, barva: '#bbbbbb', vypln: '#f7f4ee' }));
      if (t.ocasSirka) a.prvky.push(P.tisk(P.lomena(t.ocas.map(([s, q]) => [KR + 2 + (s - t.s0) * m, cy + q * m])), { sila: Math.max(0.15, t.ocasSirka * m), barva: '#ddd8d0' }));
      for (const q of t.stopy) { const S = st[q.noha] || st.p, z = q.strana === 'P' ? -1 : 1, u = (90 + q.uhel) * Math.PI / 180, c = Math.cos(u), s = Math.sin(u); a.prvky.push(...L.otisk({ prvky: S.prvky.filter(p => p.typ !== 'srst' || p.merit).map(p => Object.assign({}, p, { body: p.body.map(([X, Y]) => [KR + 2 + (q.s - t.s0) * m + (X * z * c - Y * s) * m, cy + q.t * m + (X * z * s + Y * c) * m]) })) }, 0, 0)); }
      a.prvky.push(P.text(KR, cy + h / 2 + 6.5, `${tr('délka úseku')} ${J.cislo(dl / 1000, 1)} m`, 2.8, { uziv: true, barva: SEDA })); ctverec(a, W - KR - 15, cy - 6, 12);
    });
    return [a, reseni(V.map((d, i) => [String(i + 1), `${pr.indexOf(d) + 1} ${jmeno(d)} – ${tr(J.DRAHY_VYSVETLENI[J.draha(d).typ])}`]), o.cislo)];
  }

  const UKOLY = ['Stopa se dvěma kopýtky', 'Psí stopa s drápky', 'Ptačí stopa', 'Dvě stopy téhož zvířete za sebou', 'Vyšlapaný chodníček v trávě', 'Krtinec', 'Ohlodaná šiška', 'Oříšek s dírkou', 'Pírko na zemi', 'Kůra okousaná od zvířete', 'Díra nebo nora (jen z dálky)', 'Rozrytá zem', 'Vlastní otisk boty', 'Místo, kde se stopa ztratila'];
  function lovec(o) {
    const { a, y } = arch('Lovec stop', 'Vezmi si na výlet tužku a pravítko. Co najdeš, odškrtni a napiš kde. Zvířata neruš, do nory nesahej, trusu ani mláďat se nedotýkej.', o.cislo); podpis(a, 134, 18); const kr = 11.2; let yy = y + 4;
    for (const u of UKOLY) { ctverec(a, KR, yy, 6); a.prvky.push(P.text(KR + 10, yy + 4.6, u, 4)); linka(a, KR + 86, yy + 5.4, W - 2 * KR - 86); yy += kr; }
    yy += 3; a.prvky.push(P.tisk(P.obdelnik(KR, yy, W - 2 * KR, H - 18 - yy), { sila: 0.3, barva: '#888888' }), P.text(KR + 4, yy + 6.5, 'Nakresli nejhezčí stopu a připiš, kolik měří:', 3.9));
    return [a];
  }

  function pexeso(o) {
    const r = nahoda(o.cislo + 4000), V = vyber(Object.assign({}, o, { tezke: true }), 10, r), S = 43, K5 = 4, A = [], karty = michej(V.flatMap(d => [[d, 0], [d, 1]]), r);
    for (let s = 0; s < 1; s++) {
      const { a, y } = arch('Pexeso stop', 'Podlep kartonem a rozstříhej. Dvojici tvoří stopa a jméno zvířete.', o.cislo), x0 = (W - K5 * S) / 2, R = 5; A.push(a);
      karty.forEach(([d, j], i) => { const x = x0 + (i % K5) * S, yy = y + (i / K5 | 0) * S; if (j) a.prvky.push(P.text(x + S / 2, yy + 17, jmeno(d), Math.min(5.6, 5.6 * (S - 6) / L.sirka(jmeno(d), 5.6)), { kotva: 'middle', tucne: true, uziv: true }), ...L.odstavec(x + S / 2, yy + 24, VODITKO[d.id], S - 8, 3, { kotva: 'middle', barva: '#444444' }).prvky); else a.prvky.push(...vloz(stopa(d), x + S / 2, yy + S / 2, S - 12, S - 10)); });
      const c = []; for (let i = 0; i <= K5; i++) c.push(...P.usecka(x0 + i * S, y, x0 + i * S, y + R * S)); for (let i = 0; i <= R; i++) c.push(...P.usecka(x0, y + i * S, x0 + K5 * S, y + i * S)); a.prvky.push(P.rez(c));
    }
    return A.concat(reseni(V.map(d => ['•', `${jmeno(d)}: ${tr(VODITKO[d.id])}`]), o.cislo));
  }
  const F = { spoj, zmer, vybarvi, kdo, lovec, pexeso };
  const listy = (co, o) => { const A = (F[co] || spoj)(Object.assign({ cislo: 1, tezke: false }, o)); return o && o.reseni === false && A.length > 1 ? A.slice(0, -1) : A; };
  const API = { listy, LISTY, SNADNE, TEZKE, VODITKO, JMENO, NESPOLU, UKOLY };
  if (uzel) module.exports = API; else window.STOPY_DETI = API;
})();
