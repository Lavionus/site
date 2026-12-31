/* ============================================================
   Erbovní dílna – blason_en_slovnik.js (bez DOM)
   blasonEn(erb) → anglický heraldický popis téže kresby. Není to překlad českého
   textu: skládá se přímo z erbu, stejně jako kresba.
   Názvosloví podle J. Parkera (A Glossary of Terms Used in Heraldry) a příruček
   v nápovědě stránky: dexter = pravá strana štítonoše, per fess = dělený,
   embattled = jen horní hrana, engrailed = hroty ven z figury, invected = dovnitř,
   side = rovný bok, pile throughout = klín až k protějšímu okraji.
   ============================================================ */
(function (kam) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = kam.ERBY || require('./jadro.js'), OZ = kam.ERBY_OZDOBY || require('./ozdoby.js'), B = kam.ERBY_BLASON || require('./blason_slovnik.js');
  const FIG = J.FIG;
  const T = { zlata: 'Or', stribrna: 'Argent', cervena: 'Gules', modra: 'Azure', zelena: 'Vert', cerna: 'Sable', purpurova: 'Purpure', hermelin: 'Ermine', popelcina: 'Vair', opacna: 'counterchanged' };

  /* [jednotné číslo, množné číslo, postoj, část b, část c] */
  const SELMA = 'armed and langued', KOPYTO = 'unguled', PTAK = 'beaked and legged';
  const FN = {
    lev: ['lion', 'lions', 'rampant', SELMA], lev_koruna: ['lion', 'lions', 'rampant', SELMA, 'crowned'], lev_dvouocasy: ['lion', 'lions', 'rampant queue-fourchy', SELMA], lev_cesky: ['lion', 'lions', 'rampant queue-fourchy', SELMA, 'crowned'], gryf: ['griffin', 'griffins', 'segreant', SELMA], vlk: ['wolf', 'wolves', 'rampant', SELMA], lev_kracejici: ['lion', 'lions', 'passant', SELMA],
    medved: ['bear', 'bears', 'passant', SELMA], kanec: ['boar', 'boars', 'passant', 'armed and unguled'], kanci_hlava: ['boar’s head', 'boars’ heads', 'erased', SELMA], kun: ['horse', 'horses', 'rampant', KOPYTO], jednorozec: ['unicorn', 'unicorns', 'rampant', KOPYTO, 'horned'], jelen: ['stag', 'stags', 'springing', KOPYTO, 'attired'],
    jeleni_hlava: ['stag’s head', 'stags’ heads', 'caboshed', '', 'attired'], byci_hlava: ['bull’s head', 'bulls’ heads', 'caboshed', 'horned', 'ringed through the nose'], beran: ['ram', 'rams', 'passant', KOPYTO, 'horned'], zajic: ['hare', 'hares', 'courant', 'armed'],
    orlice: ['eagle', 'eagles', 'displayed', 'beaked and armed'], orlice_perizonium: ['eagle', 'eagles', 'displayed', 'beaked and armed', 'charged on the breast and wings with a trefoiled crescent'], orli_kridlo: ['eagle’s wing', 'eagles’ wings', ''], spar: ['eagle’s leg', 'eagles’ legs', 'erased', 'armed'],
    kohout: ['cock', 'cocks', '', 'beaked and armed', 'combed and wattled'], havran: ['raven', 'ravens', '', PTAK, 'holding in the beak a ring'], sova: ['owl', 'owls', 'guardant', PTAK], labut: ['swan', 'swans', 'naiant', 'beaked'], cap: ['stork', 'storks', '', PTAK], holubice: ['dove', 'doves', 'volant', 'beaked', 'holding in the beak a sprig'],
    ryba: ['fish', 'fishes', 'naiant', 'finned'], delfin: ['dolphin', 'dolphins', 'embowed', 'finned'], rak: ['crayfish', 'crayfishes', 'erect'], musle: ['escallop', 'escallops', ''], had: ['serpent', 'serpents', 'erect', 'langued'], drak: ['dragon', 'dragons', 'rampant', SELMA], vcela: ['bee', 'bees', 'volant', 'winged'],
    ruze: ['rose', 'roses', '', 'seeded', 'barbed'], lilie: ['fleur-de-lis', 'fleurs-de-lis', '', 'banded'], lipovy_list: ['linden leaf', 'linden leaves', ''], lipova_ratolest: ['linden sprig', 'linden sprigs', ''], dubova_ratolest: ['oak sprig', 'oak sprigs', '', 'fructed'], jetel: ['trefoil', 'trefoils', 'slipped'], klas: ['ear of wheat', 'ears of wheat', ''], snop: ['garb', 'garbs', '', 'banded'],
    hrozen: ['bunch of grapes', 'bunches of grapes', '', 'slipped and leaved'], strom: ['linden tree', 'linden trees', 'eradicated', 'the trunk'], jedle: ['fir tree', 'fir trees', '', 'the trunk'], lekno: ['water-lily leaf', 'water-lily leaves', 'pendent'], ostrev: ['ragged staff', 'ragged staves', ''],
    hvezda5: ['mullet of five points', 'mullets of five points', ''], hvezda: ['mullet of six points', 'mullets of six points', ''], hvezda8: ['mullet of eight points', 'mullets of eight points', ''], kometa: ['comet', 'comets', ''], slunce: ['sun in splendour', 'suns in splendour', ''], pulmesic: ['crescent', 'crescents', ''], mesic: ['increscent with a face', 'increscents with faces', ''], plamen: ['flame', 'flames', ''],
    kriz_recky: ['Greek cross', 'Greek crosses', ''], kriz_latinsky: ['Latin cross', 'Latin crosses', ''], kriz_tlapaty: ['cross paty', 'crosses paty', ''], kriz_maltezsky: ['Maltese cross', 'Maltese crosses', ''], kriz_jetelovy: ['cross botonny', 'crosses botonny', ''], kriz_liliovy: ['cross flory', 'crosses flory', ''], kriz_kotvovy: ['cross moline', 'crosses moline', ''], kriz_ondrejsky: ['saltire', 'saltires', 'couped'], kriz_patriarsi: ['patriarchal cross', 'patriarchal crosses', ''],
    koruna: ['crown', 'crowns', '', 'jewelled'], kalich: ['chalice', 'chalices', ''], kniha: ['open book', 'open books', '', 'bound'], zvon: ['church bell', 'church bells', '', 'the clapper'], srdce: ['heart', 'hearts', ''], ruka: ['arm', 'arms', 'couped and embowed', 'holding a sword'],
    mec: ['sword', 'swords', 'erect', 'hilted'], sekera: ['axe', 'axes', '', 'hafted'], halapartna: ['halberd', 'halberds', '', 'shafted'], sip: ['arrow', 'arrows', 'point upward', 'flighted'], strela: ['arrow point upward', 'arrows point upward', 'the shaft ending in two rings'], luk: ['bow', 'bows', 'bent', 'with an arrow'], palcat: ['mace', 'maces', '', 'handled'], podkova: ['horseshoe', 'horseshoes', ''], stit: ['escutcheon', 'escutcheons', '', 'bordered'],
    klic: ['key', 'keys', 'erect, the wards upward and to dexter'], kladivka: ['miner’s hammer and pick in saltire', 'pairs of miner’s hammers and picks in saltire', '', 'hafted'], kotva: ['anchor', 'anchors', ''], kolo_palecne: ['cogwheel', 'cogwheels', ''], kolo_mlynske: ['mill-wheel', 'mill-wheels', ''], kolo_vozove: ['cartwheel', 'cartwheels', ''], srp: ['sickle', 'sickles', '', 'handled'], radlice: ['ploughshare', 'ploughshares', ''], kladivo: ['hammer', 'hammers', '', 'hafted'],
    nuzky: ['pair of scissors', 'pairs of scissors', 'open'], kruzidlo: ['pair of compasses', 'pairs of compasses', 'open'], vahy: ['pair of scales', 'pairs of scales', ''], lyra: ['lyre', 'lyres', '', 'stringed'], roh: ['hunting horn', 'hunting horns', '', 'stringed and garnished'], lod: ['sailing ship', 'sailing ships', '', 'the sail', 'the pennon'], pochoden: ['torch', 'torches', 'inflamed', 'the flame'], dzban: ['jug', 'jugs', ''],
    routa: ['lozenge', 'lozenges', ''], kotouc: ['roundel', 'roundels', ''], kruh: ['annulet', 'annulets', ''],
    vez: ['tower', 'towers', 'masoned', '', 'the gate and window'], hradba: ['embattled wall with a tower', 'embattled walls with a tower', 'masoned', 'roofed', 'the gate and window'], hrad: ['castle with two towers', 'castles with two towers', '', 'roofed', 'the gate and windows'], kostel: ['church', 'churches', '', 'roofed', 'the doors and windows'], most: ['bridge of three arches', 'bridges of three arches', 'masoned'], brana: ['embattled gateway', 'embattled gateways', 'masoned', 'with a portcullis'],
  };
  const jm = id => { const f = FIG[id]; return f.def ? [f.en[0], f.en[1], '', 'the trimmings', 'the details'] : FN[id]; };
  const CIS = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const clen = s => (/^(uni|ewe|one|ear of)/i.test(s) ? (/^ear/i.test(s) ? 'an ' : 'a ') : /^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
  const a = s => s.length < 2 ? s.join('') : s.slice(0, -1).join(', ') + ' and ' + s[s.length - 1];
  const velke = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ================= figury ================= */
  function casti(g) {                              // totéž pravidlo jako v českém popisu: uvádí se jen to, co se liší
    const f = FIG[g.id], tt = J.tinkturyFigury(g), v = [], j = jm(g.id);
    for (const [k, i] of [['b', 3], ['c', 4]]) { const c = f.casti[k]; if (!c) continue; const mlci = c.vzdy ? null : c.mlci || (c.vych === 'cerna' ? 'cerna' : c.vych ? null : g.t); if ((tt[k] === 'opacna' || tt[k] === mlci) && !(c.co === 'koruna' && tt[k] !== 'opacna')) { if (c.co === 'koruna') v.push(j[i]); continue; } v.push(`${g.n > 1 && /^(holding|with|charged)/.test(j[i]) ? 'each ' : ''}${j[i]} ${T[tt[k]]}`); }
    return v.join(' and ');
  }
  const rady = r => a(r.split(',').map(x => x === '1' ? 'one' : CIS[+x]));
  const ROZ = { vedle: 'in fess', pod: 'in pale', kosmo: 'in bend', sikmo: 'in bend sinister', kruh: 'in annulo', kriz: 'in saltire' }, POL = { kosmo: 'bendwise', sikmo: 'bendwise sinister', lezici: 'fesswise', dolu: 'inverted' };
  /** volby: roz = čím nahradit obvyklé rozmístění ('' = mlčet), bezT = bez tinktury a částí (klenot „as in the arms“) */
  function fraze(g, volby) {
    volby = volby || {}; const f = FIG[g.id], [sg, pl, po] = jm(g.id), s = []; let j = g.n > 1 ? pl : sg; if (g.rost) j = 'demi-' + j;
    // „a tower Sable masoned“: tinktura hned za slovem masoned by platila spárám, ne věži
    const zdivo = po === 'masoned'; s.push(j); if (zdivo) { /* až za tinkturou */ } else if (po && !((g.pol || g.rozm === 'kriz') && /^(erect|point)/.test(po))) s.push(po); else if (po && /wards/.test(po)) s.push('');
    if (g.zrc) s.push(['zver', 'baje', 'ptaci', 'voda'].includes(f.sk) ? 'contourny' : 'turned to sinister'); if (g.pol) s.push(POL[g.pol]);
    const roz = volby.roz != null ? volby.roz : g.rozm.includes(',') ? (g.rozm === '2,1' ? '' : rady(g.rozm)) : g.rozm ? ROZ[g.rozm] : g.n === 2 && volby.stred ? 'in fess' : volby.pod && g.n > 1 ? 'in pale' : '';
    if (roz && roz[0] !== '(') s.push(roz); if (!volby.bezT) { const c = casti(g); s.push(T[g.t], zdivo ? 'masoned' + (c && !/^with/.test(c) ? ',' : '') : '', c); } else if (g.id === 'lev_koruna' || g.id === 'lev_cesky') s.push('crowned'); if (roz && roz[0] === '(') s.push(roz);
    const t = s.filter(Boolean).join(' '); return g.n > 1 ? CIS[g.n] + ' ' + t : clen(t);
  }

  /* ================= heroldské figury ================= */
  const REZ = { rovny: '', vlnity: 'wavy', cimburovy: 'embattled', pilovity: 'indented', oblakovy: 'nebuly', oblouckovy: 'engrailed' };
  function herold(h) {
    const vic = h.n > 1, z = h.mod === 'zuzene', c = vic ? CIS[h.n] + ' ' : 'a ', R = ['oblakovy', 'oblouckovy'].includes(h.rez) ? '' : REZ[h.rez], za = R ? '' : h.rez === 'rovny' ? '' : ` ${REZ[h.rez]} on the upper edge`, r = R ? ' ' + R : '';
    const N = { brevno: () => c + (vic ? 'bars' : z ? 'bar' : 'fess'), kul: () => c + (vic ? 'pallets' : z ? 'pallet' : 'pale'), kosme: () => c + (vic ? 'bendlets' : z ? 'bendlet' : 'bend'), sikme: () => c + (vic ? 'bendlets' : z ? 'bendlet' : 'bend') + ' sinister', krokev: () => c + (vic ? 'chevrons' : 'chevron'), kriz: () => z ? 'a fillet cross' : 'a cross', ondrejsky: () => z ? 'a fillet saltire' : 'a saltire',
      hrot: () => h.mod === 'snizene' ? 'a pile inverted' : 'a pile inverted throughout' + (h.mod === 'vydute' ? ' with concave sides' : ''), klin: () => h.mod === 'zkracene' ? 'a pile' : 'a pile throughout', bok_p: () => 'a side dexter', bok_l: () => 'a side sinister' }[h.typ]();
    const m = h.typ === 'hrot' ? '' : { snizene: ' abased', zvysene: ' enhanced', prevracene: ' inverted' }[h.mod] || ''; return `${N}${m}${r}${za} ${T[h.t]}`;
  }
  const STR = { nahore: 'in chief', vpravo: 'in dexter', vlevo: 'in sinister', dole: 'in base' };
  function radyKolem(h, g) {
    const k = J.kolemKolik(h, g.n, g.rozm); if (!k) return g.rozm.includes(',') && g.rozm !== '2,1' ? `(${rady(g.rozm)})` : ''; const p = Object.values(k);
    if (g.n < 2 || p.every(x => x === 1) || g.n === 3 && k.nahore === 2 && k.dole === 1 && h.typ !== 'kriz') return ''; return `(${B.STRANY.filter(([m]) => k[m]).map(([m]) => `${k[m] === 1 ? 'one' : CIS[k[m]]} ${STR[m]}`).join(', ')})`;
  }

  /* ================= pole a štít ================= */
  const SUDE = { del: 'bars', pol: 'pallets', kos: 'bendlets', sik: 'bendlets sinister' };
  function podklad(y) {
    const ab = `${T[y.a]} and ${T[y.b]}`; if (y.vz === 'plna') return T[y.a]; if (y.vz === 'sach') return 'Checky ' + ab; if (y.vz === 'rout') return 'Lozengy ' + ab; if (y.vz === 'sten') return 'Gyronny of eight ' + ab;
    const r = y.vz === 'pol' && y.rez === 'oblouckovy' ? 'invected' : REZ[y.rez], n = y.n + 1;
    if (n & 1 && ['rovny', 'vlnity'].includes(y.rez)) return `${T[y.a]}, ${CIS[y.n / 2]} ${SUDE[y.vz]}${r ? ' ' + r : ''} ${T[y.b]}`;    // lichý počet pruhů = pole a na něm břevna
    return [{ del: 'Barry', pol: 'Paly', kos: 'Bendy', sik: 'Bendy sinister' }[y.vz], r, 'of', CIS[n], ab].filter(Boolean).join(' ');
  }
  const PER = { deleny: 'Per fess', polceny: 'Per pale', ctvrceny: 'Quarterly', kosmo: 'Per bend', sikmo: 'Per bend sinister', kosmo_ctvrceny: 'Per saltire', deleny2: 'Tierced per fess', polceny2: 'Tierced per pale', del_dole: 'Per fess', del_nahore: 'Per fess', pol_vlevo: 'Per pale' }, PER2 = { del_dole: 'the base per pale', del_nahore: 'the chief per pale', pol_vlevo: 'the sinister side per fess' };
  const KDE = { deleny: ['in chief', 'in base'], kosmo: ['in chief', 'in base'], sikmo: ['in chief', 'in base'], polceny: ['dexter', 'sinister'], ctvrceny: ['first', 'second', 'third', 'fourth'], kosmo_ctvrceny: ['in chief', 'dexter', 'sinister', 'in base'], deleny2: ['in chief', 'in the centre', 'in base'], polceny2: ['dexter', 'centre', 'sinister'], del_dole: ['in chief', 'dexter base', 'sinister base'], del_nahore: ['dexter chief', 'sinister chief', 'in base'], pol_vlevo: ['dexter', 'sinister chief', 'sinister base'] };
  const deleniText = p => PER[p.deleni] + (REZ[p.rez] ? ' ' + REZ[p.rez] : '');
  function prosteDeleni(p) {
    const t = p.pole.map(q => T[q.vyp.a]), z = deleniText(p); if (p.deleni === 'del_dole') return `${z} ${t[0]} and, ${PER2.del_dole}, ${t[1]} and ${t[2]}`; if (p.deleni === 'del_nahore') return `${z}, ${PER2.del_nahore}, ${t[0]} and ${t[1]}, and the base ${t[2]}`; if (p.deleni === 'pol_vlevo') return `${z} ${t[0]} and, ${PER2.pol_vlevo}, ${t[1]} and ${t[2]}`;
    return z + ' ' + a(t.length === 4 && t[0] === t[3] && t[1] === t[2] ? t.slice(0, 2) : t);
  }
  const kus = (k, o) => {
    const r = k === 'hlava' && o.rez === 'oblouckovy' ? 'invected' : REZ[o.rez] || '', n = o.rez === 'oblouk' ? 'mount' : k === 'hlava' ? 'chief' : 'base', z = `a ${n}${r ? ' ' + r : ''} ${T[o.t]}${o.rez === 'oblouk' ? ' in base' : ''}`; return o.fig ? `on ${z} ${fraze(o.fig)}` : z;
  };
  /** Figury a vše další na poli; pres = pole už má vlastní náplň, takže hlavní figura leží „over all“. */
  function obsah(o, pres) {
    const v = [], vm = m => o.figs.filter(g => g.misto === m), kol = vm('kolem');
    if (o.her) { const na = vm('na'), bet = kol.length ? ' between ' + kol.map(g => fraze(g, { roz: radyKolem(o.her, g) })).join(' and ') : ''; let t = herold(o.her) + bet; if (na.length) t = `on ${t}${bet ? ',' : ''} ${na.map(g => fraze(g)).join(' and ')}`; v.push(t); for (const g of vm('pres')) v.push('over all ' + fraze(g, { stred: 1 })); }
    else { const st = vm('stred')[0]; if (st) v.push(fraze(st, { stred: 1 }) + (kol.length ? ' between ' + kol.map(g => fraze(g, { roz: g.rozm.includes(',') && g.rozm !== '2,1' ? `(${rady(g.rozm)})` : '' })).join(' and ') : '')); }
    for (const m of ['nahore', 'vpravo', 'vlevo', 'dole']) { const g = vm(m); if (g.length) v.push(STR[m] + ' ' + g.map(x => fraze(x, { pod: m[0] === 'v' })).join(' and ')); }
    if (pres && v.length && !/^over all/.test(v[0])) v[0] = 'over all ' + v[0];
    if (o.limec) v.push(`in chief a label of ${CIS[o.limec.n]} points ${T[o.limec.t]}`); for (const k of ['hlava', 'pata']) if (o[k]) v.push(kus(k, o[k])); if (o.lem) v.push(`all within a bordure ${T[o.lem.t]}`);
    return v;
  }
  /** Celé pole i s náplní: „Azure, a lion rampant Or“; dělené: „Per pale: dexter …; sinister …“, hlouběji v závorkách. */
  const TINKT = Object.values(T), male = s => TINKT.includes(/^\w+/.exec(s)[0]) ? s : s.charAt(0).toLowerCase() + s.slice(1);   // uvnitř věty: „dexter per pale“, ale „dexter Or“
  const pole = (o, hl) => male(poleP(o, hl));
  function poleP(o, hl) {
    const y = o.vyp; if (!o.pod) { const sudy = 'del pol kos sik'.includes(y.vz) && !(y.n & 1) && ['rovny', 'vlnity'].includes(y.rez), z = podklad(y) + (o.poset ? ` semy of ${jm(o.poset.id)[1]}${jm(o.poset.id)[2] ? ' ' + jm(o.poset.id)[2] : ''} ${T[o.poset.t]}` : ''); return [z, ...obsah(o, sudy)].join(', '); }
    return deleno(o.pod, o, o.pod.stredni, hl);
  }
  function deleno(p, o, st, hl) {
    const stText = st ? `over all an inescutcheon ${st.pod ? '(' + pole(st, hl + 1) + ')' : bezNaplne(st) ? pole(st, hl) : '(' + pole(st, hl) + ')'}` : ''; if (p.pole.every(J.prosty)) return [prosteDeleni(p), ...obsah(o, false), stText].filter(Boolean).join(', ');
    const c = [], hot = {}; p.pole.forEach((q, i) => { if (hot[i]) return; const s = [KDE[p.deleni][i]]; if (p.pole.length === 4) p.pole.forEach((w, j) => { if (j > i && JSON.stringify(w) === JSON.stringify(q)) { s.push(KDE[p.deleni][j]); hot[j] = 1; } }); c.push(a(s) + ' ' + pole(q, hl + 1)); }); c.push(...obsah(o, true)); if (stText) c.push(stText);
    const z = deleniText(p) + (PER2[p.deleni] ? ', ' + PER2[p.deleni] : ''); return hl ? `${z} (${c.join('; ')})` : `${z}: ${c.join('; ')}`;
  }
  const bezNaplne = o => !o.her && !o.figs.length && !o.limec && !o.hlava && !o.pata && !o.lem;
  const stit = e => velke(e.pole.length === 1 ? [pole(e.pole[0], 0), e.stredni ? 'over all an inescutcheon ' + (bezNaplne(e.stredni) && !e.stredni.pod ? pole(e.stredni, 1) : '(' + pole(e.stredni, 1) + ')') : ''].filter(Boolean).join(', ') : deleno(e, e.celek, e.stredni, 0)) + '.';

  /* ================= mimo štít ================= */
  const jedna = (g, n) => J.skupina(Object.assign({}, g, n > 1 ? { n: 2, rozm: n === 3 ? 'kriz' : '' } : { n: 1 }), 'stred');
  function nad(e, kde) {
    const v = []; if (e.prilba !== 'zadna') { const { a: x, b: y } = e.pokryv, dv = x === y ? T[x] : `${T[x]} and ${T[y]}`; v.push(`On the ${kde} a ${{ kolci: 'tilting helm', mrizkova: 'barred helm', kbelikova: 'great helm' }[e.prilba]}${e.ozdoba === 'tocenice' ? ` with a torse ${dv}` : e.ozdoba === 'korunka' ? ' with a crest coronet Or' : ''}, mantling ${T[x]}${x === y ? '' : ` doubled ${T[y]}`}.`); if (e.klenot) v.push('Crest: ' + klenot(e) + '.'); }
    return v;
  }
  function klenot(e) {
    const k = e.klenot, g = k.fig, dva = k.da === k.db ? T[k.da] : null; let f = '', d = '';
    if (g) { const vz = B.vzorVeStitu(e, g.id); f = vz && ['id', 't', 'b', 'c', 'zrc', 'pol'].every(q => vz[q] === g[q]) && vz.n === 1 ? fraze(Object.assign({}, g, { zrc: 0, pol: '' }), { bezT: 1 }) + ' as in the arms' : fraze(g); }
    if (k.doplnek === 'pera') { d = `five ostrich feathers ${dva || `${T[k.da]} and ${T[k.db]}`}`; if (g) d = 'before ' + d; } else if (k.doplnek !== 'zadny') { const [n1, n2] = k.doplnek === 'kridla' ? ['eagle’s wing', 'eagles’ wings'] : ['buffalo horn', 'buffalo horns']; d = dva ? `two ${n2} ${dva}` : `${clen(n1)} ${T[k.da]} and another ${T[k.db]}`; if (g) d = 'between ' + d; }
    return [f, d].filter(Boolean).join(' ');
  }
  function vety(e, volby) {
    e = J.normalizuj(e); volby = volby || {}; const v = [], motto = () => { if (e.heslo) v.push(`Motto: “${e.heslo}”.`); };
    const spol = kde => { const o = e.odznak, s = []; if (o) s.push({ retez: () => `The shield encircled by a chain ${T[o.t]} with ${fraze(jedna(o.fig, 1))} pendent.`, stuha: () => `Pendent below the shield from a ribbon ${T[o.t]} ${fraze(jedna(o.fig, 1))}.`, kriz: () => `Behind the shield ${fraze(jedna(o.fig, 1))}.`, zkrizene: () => `Behind the shield ${fraze(jedna(o.fig, 3))}.` }[o.typ]()); if (e.koruna) s.push(`${kde} ${OZ.KORUNY[e.koruna.typ].en}.`); return s; };
    const nosi = () => { const s = e.stitonosi; if (!s) return; const { p, l } = s; v.push(`${p && l ? 'Supporters' : 'Supporter'}: ${p && l && JSON.stringify(p) === JSON.stringify(l) ? fraze(jedna(p, 2)) : [p && 'dexter ' + fraze(jedna(p, 1)), l && 'sinister ' + fraze(jedna(l, 1))].filter(Boolean).join('; ')}${s.puda ? `, on ${s.puda.typ === 'travnik' ? 'a grassy mount' : 'an arabesque'} ${T[s.puda.t]}` : ''}.`); };
    if (e.druhy) { v.push('Two shields side by side.'); [[e, 'First arms'], [e.druhy, 'Second arms']].forEach(([q, n]) => { const s = [stit(q)]; if (!volby.jenStit) s.push(...nad(q, 'shield')); v.push(`${n}: ${s[0]}`, ...s.slice(1)); }); if (volby.jenStit) return v; const i = v.length; v.push(...spol('Above both shields')); nosi(); motto(); if (v.length > i) v[i] = 'Together: ' + v[i]; return v; }
    v.push(stit(e)); if (volby.jenStit) return v; v.push(...spol('On the shield'), ...nad(e, e.koruna ? 'coronet' : 'shield')); nosi(); motto(); return v;
  }
  const X = { blason: (e, v) => vety(e, v).join(' '), vety, fraze, FN, T };
  if (uzel) module.exports = X;
  kam.ERBY_BLASON_EN = X;
})(typeof globalThis !== 'undefined' ? globalThis : this);
