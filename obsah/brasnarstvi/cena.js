/* brasnarstvi/cena.js – kalkulace z cen, které zadá uživatel, seznam materiálu a nářadí (bez DOM, jde i v node).
   BRASNA_CENA.spocti(r, k) → {radky: [[co, kolik, cena]], material, prace, celkem, kus, kusu, chybi: [cesta]}; k = BRASNA_LISTY.kuze(r)
   BRASNA_CENA.material(r, k) → [[klíč, co, kolik]] · .naradi(r) → [[klíč, co, k čemu]] */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, J = uzel ? require('./jadro.js') : window.BRASNA, cz = J.cz, DM = 1e4;
  /** Kolik kůže se počítá: zabraný obdélník na kůži, plocha dílů s odpadem, nebo celé kusy. */
  function kuzeMnozstvi(r, k, mat) {
    const c = r.p.cena, s = k.sady.find(x => x.mat === mat); if (!s) return null;
    if (c.zpusob === 'kus') return { kusu: s.kusu };
    if (c.zpusob === 'dily') return { dm2: s.plocha * (1 + c.odpad / 100) / DM };
    return { dm2: s.zabrano / DM };
  }
  function spocti(r, k) {
    const c = r.p.cena, R = [], chybi = []; let material = 0; if (!r.dily.length) return { radky: R, material: 0, prace: 0, celkem: 0, kus: 0, kusu: c.kusu, chybi };
    const pridej = (co, kolik, cena, cesta, zadano) => { if (!zadano) { chybi.push(cesta); return; } R.push([co, kolik, cena]); material += cena; };
    for (const [m, jm] of [['A', 'Vnější kůže'], ['B', 'Vnitřní kůže']]) { const q = kuzeMnozstvi(r, k, m); if (!q) continue; if (q.kusu != null) pridej(jm, `${q.kusu} ks`, q.kusu * c['kus' + m], 'cena.kus' + m, c['kus' + m]); else pridej(jm, `${cz(q.dm2, 1)} dm²`, q.dm2 * c['kuze' + m], 'cena.kuze' + m, c['kuze' + m]); }
    if (r.nit) pridej('Nit', `${cz(r.nit / 1000, 1)} m`, r.nit / 1000 * c.nit, 'cena.nit', c.nit); if (c.kovani) pridej('Kování', '', c.kovani, 'cena.kovani', true); if (c.ostatni) pridej('Ostatní', 'lepidlo, vosk, barva', c.ostatni, 'cena.ostatni', true);
    const prace = c.hodin * c.sazba; if (prace) R.push(['Práce', `${cz(c.hodin, 1)} h`, prace]); const zaklad = material + prace, prirazka = zaklad * c.prirazka / 100; if (prirazka) R.push(['Přirážka', `${cz(c.prirazka)} %`, prirazka]); const kus = zaklad + prirazka;
    return { radky: R, material, prace, prirazka, kus, kusu: c.kusu, celkem: kus * c.kusu, chybi };
  }
  const penize = (x, m) => { const v = Math.round(x * 100) / 100, cele = Math.abs(v) >= 100 || Math.abs(v - Math.round(v)) < 0.005; return (cele ? String(Math.round(v)) : v.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0' + m; };

  /** Kování a ostatní věci podle výrobku. */
  function kovani(r) {
    const k = r.druh, q = r.p[k], V = [], a = (kl, co, kolik) => V.push([kl, co, kolik]), mm = x => `${cz(x, 1)} mm`, ma = i => r.dily.some(d => d.id.startsWith(i));
    if (k === 'opasek') { a('prezka', 'Přezka s trnem', `1 ks, vnitřní šířka ${mm(q.sirka)}`); if (q.spoj === 'nyty') a('nyty', 'Nýty nebo šroubky', `${r.sevy.filter(s => s.typ === 'nyt').reduce((x, s) => x + s.n, 0)} ks, na ${mm(2 * q.t)} kůže`); }
    if (k === 'hodinky') { a('prezka', 'Přezka na řemínek', `1 ks, šířka ${mm(q.prezka)}`); a('osicky', 'Osičky k hodinkám', `2 ks, délka ${mm(q.sirka)}`); }
    if (k === 'popruh') { if (q.typ === 'stavitelny') a('prezka', 'Přezka s trnem', `1 ks, vnitřní šířka ${mm(q.sirka)}`); a('karabina', 'Karabina', `2 ks, oko na pásek ${mm(q.sirka)}`); }
    if (k === 'obojek') { a('prezka', 'Přezka s trnem', `1 ks, vnitřní šířka ${mm(q.sirka)}`); a('dkrouzek', 'D kroužek svařovaný', `1 ks, uvnitř široký aspoň ${mm(Math.ceil(q.sirka + 1))}`); } if (k === 'voditko') a('karabina', 'Karabina', `1 ks, oko na pásek ${mm(q.sirka)}`);
    if (k === 'klicenka') a('krouzek', 'Kroužek na klíče', `1 ks, průměr ${mm(q.krouzek)}`); if (r.sevy.some(s => s.typ === 'druk')) a('druk', 'Druk nebo magnet', '1 ks'); if (k === 'taska' && ma('oko')) { a('okruzek', 'Obdélníkový kroužek', `2 ks, vnitřní šířka ${mm(r.dily.find(d => d.id === 'okoL').obal[2])}`); }
    if (k === 'zapisnik') { a('guma', 'Kulatá gumička', r.vysledky.filter(v => /^Gumička/.test(v[0])).map(v => v[1]).join(' + ') + `, ⌀ ${mm(q.guma)}`); a('sesity', 'Sešity', `${q.vlozek} ks, ${cz(q.w)} × ${cz(q.h)} mm`); } if (k === 'pytlik') a('snura', 'Šňůrka', r.vysledky.find(v => v[0] === 'Šňůrka')[1] + `, ⌀ ${mm(q.snurka)}`);
    return V;
  }
  function material(r, k) {
    const V = []; if (!r.dily.length) return V; for (const [m, jm] of [['A', 'Vnější kůže'], ['B', 'Vnitřní kůže']]) { const s = k.sady.find(x => x.mat === m); if (s) V.push(['kuze' + m, jm, `${cz(s.t, 1)} mm, ${s.kusu > 1 ? s.kusu + ' ks' : '1 ks'} ${cz(r.p[r.druh].kuzeS)} × ${cz(r.p[r.druh].kuzeV)} mm`]); }
    if (r.nit) V.push(['nit', 'Voskovaná nit', `${cz(r.nit / 1000, 1)} m`]); V.push(...kovani(r)); V.push(['lepidlo', 'Lepidlo na kůži', 'kontaktní nebo disperzní'], ['vosk', 'Vosk nebo přípravek na hrany', '']); return V;
  }
  /** Průměry otvorů, které se vysekávají. */
  const prumery = r => [...new Set(r.dily.flatMap(d => d.kruhy.map(k => Math.round(k[2] * 10) / 10)))].sort((a, b) => a - b);
  function naradi(r) {
    const V = [], a = (k, co, proc) => V.push([k, co, proc || '']); if (!r.dily.length) return V; const q = r.p[r.druh], nit = r.sevy.some(s => s.typ === 'nit'), P = prumery(r), otvor = r.dily.flatMap(d => (d.O.length - d.kruhy.length > 1 ? d.O.slice(1, d.O.length - d.kruhy.length) : []));
    a('nuz', 'Ostrý nůž a kovové pravítko', 'řezání dílů'); a('podlozka', 'Řezací podložka', '');
    if (nit) { a('vidlicky', `Vidličky ${cz(q.roztec, 2)} mm`, 'víc zubů na rovné úseky, dva zuby do oblouků'); a('sidlo', 'Šídlo', 'naznačení děr, dotažení silných vrstev'); a('jehly', 'Dvě sedlářské jehly s tupou špičkou', 'nit projde každou dírou dvakrát'); a('svorka', 'Šicí svěrák nebo svorky', 'držení dílů při šití'); }
    if (nit || P.length) a('palicka', 'Palička a podložka na sekání', 'polyamidová nebo dřevěná palička'); if (P.length) a('prubojnik', `Průbojník ${P.map(x => cz(x, 1)).join(', ')} mm`, 'otvory a dírky');
    if (otvor.length) { const s = Math.min(...otvor.map(o => { const b = o.reduce((m, e) => [Math.min(m[0], e[0]), Math.min(m[1], e[1]), Math.max(m[2], e[0]), Math.max(m[3], e[1])], [1e9, 1e9, -1e9, -1e9]); return Math.min(b[2] - b[0], b[3] - b[1]); })); a('drazka', `Průbojník ${cz(s, 1)} mm na konce otvoru`, 'mezi dvěma dírami otvor dořízněte nožem'); }
    if (/Ztenčete|ztenčete/.test(r.postup.join(' '))) a('ztenc', 'Nůž na ztenčování', 'přehyby a překryvy'); if (r.sevy.some(s => s.typ === 'druk')) a('drukN', 'Razník na druky', 'podle velikosti druku'); if (r.sevy.some(s => s.typ === 'nyt')) a('nytN', 'Nýtovač nebo šroubovák', '');
    if (r.razba) { if (r.razba.text.length) a('monogram', `Razidla písmen ${cz(r.p.razba.vel, 1)} mm`, 'nebo laser, plotr či tavné pero'); if (r.razba.linka.length) a('linkovac', 'Drážkovač nebo kružítko na linku', `${cz(q.kraj + r.p.razba.odsun, 1)} mm od kraje`); if (r.razba.razidla.length) a('razidlo', `Razidlo ${cz(r.p.razba.razidlo, 1)} mm`, 'zdobení okraje'); }
    a('hrany', 'Srážeč hran, brusný papír 240–600 a hladítko', 'konečná úprava hran'); return V;
  }
  const API = { spocti, material, naradi, kovani, penize, prumery, kuzeMnozstvi }; if (uzel) module.exports = API; else window.BRASNA_CENA = API;
})();
