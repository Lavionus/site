/* Křivítka – bezpečný překladač matematických výrazů (žádné eval ani Function).
   Gramatika: součet := součin (('+'|'-') součin)* · součin := unární (('*'|'/'|implicitně) unární)* ·
   unární := ('-'|'+') unární | mocnina · mocnina := prvek ('^' unární)? (zprava) · prvek := číslo | jméno | funkce(arg; arg) | (výraz).
   Proměnné jen z povoleného seznamu (x nebo t), konstanty pi, π, e. Desetinná tečka; čárka odděluje argumenty.
   preloz(text, ['x']) → {f(hodnota), chyba, pozice, pouzite} · hodnota(text) → {h, chyba} (konstantní výraz). */
(function () {
  'use strict';
  const MAX_DELKA = 300, MAX_UZLU = 400, MAX_HLOUBKA = 40;
  /** Funkce: jméno → [počet argumentů (min, max), výpočet]. Mapa bez prototypu – jméno z textu nikdy nesáhne na Object.prototype. */
  const FUNKCE = Object.create(null);
  const f1 = (jm, fn) => { FUNKCE[jm] = [1, 1, fn]; };
  f1('sin', Math.sin); f1('cos', Math.cos); f1('tan', Math.tan); f1('tg', Math.tan);
  f1('cot', x => 1 / Math.tan(x)); f1('cotg', x => 1 / Math.tan(x));
  f1('asin', Math.asin); f1('acos', Math.acos); f1('atan', Math.atan); f1('arcsin', Math.asin); f1('arccos', Math.acos); f1('arctg', Math.atan);
  f1('sinh', Math.sinh); f1('cosh', Math.cosh); f1('tanh', Math.tanh);
  f1('sqrt', Math.sqrt); f1('cbrt', Math.cbrt); f1('abs', Math.abs); f1('exp', Math.exp);
  f1('ln', Math.log); f1('log', Math.log10); f1('log10', Math.log10); f1('log2', Math.log2);
  f1('sign', Math.sign); f1('floor', Math.floor); f1('ceil', Math.ceil); f1('round', Math.round);
  f1('rad', x => x * Math.PI / 180); f1('deg', x => x * 180 / Math.PI);
  FUNKCE.atan2 = [2, 2, Math.atan2]; FUNKCE.pow = [2, 2, Math.pow]; FUNKCE.hypot = [2, 2, Math.hypot];
  FUNKCE.min = [2, 8, (...a) => Math.min(...a)]; FUNKCE.max = [2, 8, (...a) => Math.max(...a)];
  const KONSTANTY = Object.create(null);
  KONSTANTY.pi = Math.PI; KONSTANTY['π'] = Math.PI; KONSTANTY.e = Math.E;
  const SEZNAM_FUNKCI = Object.keys(FUNKCE);

  class Chyba extends Error { constructor(text, pozice) { super(text); this.pozice = pozice; } }

  /** Tokeny: {t: 'cislo'|'jmeno'|'op'|'(' |')'|'sep'|'konec', h, i}. */
  function tokeny(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
        if (!m) throw new Chyba(`Neplatné číslo u „${s.slice(i, i + 6)}“.`, i);
        out.push({ t: 'cislo', h: Number(m[0]), i }); i += m[0].length;
        if (s[i] === '.') throw new Chyba('Číslo má dvě desetinné tečky.', i);
        continue;
      }
      if (/[A-Za-z_π]/.test(c)) {
        const m = /^[A-Za-z_π][A-Za-z_0-9]*/.exec(s.slice(i));
        out.push({ t: 'jmeno', h: m[0], i }); i += m[0].length; continue;
      }
      if ('+-*/^'.includes(c)) { out.push({ t: 'op', h: c, i }); i++; continue; }
      if (c === '·' || c === '×') { out.push({ t: 'op', h: '*', i }); i++; continue; }
      if (c === '−' || c === '–') { out.push({ t: 'op', h: '-', i }); i++; continue; }
      if (c === '(' || c === ')') { out.push({ t: c, h: c, i }); i++; continue; }
      if (c === ',' || c === ';') { out.push({ t: 'sep', h: c, i }); i++; continue; }
      throw new Chyba(`Nepovolený znak „${c}“.`, i);
    }
    out.push({ t: 'konec', h: '', i: s.length });
    return out;
  }

  /** Překlad do stromu uzavřených funkcí (closures) – vyhodnocení je jen aritmetika nad čísly. */
  function preloz(text, promenne = ['x']) {
    const s = String(text == null ? '' : text);
    const vysl = { f: null, chyba: '', pozice: -1, pouzite: [] };
    try {
      if (!s.trim()) throw new Chyba('Výraz je prázdný.', 0);
      if (s.length > MAX_DELKA) throw new Chyba(`Výraz je delší než ${MAX_DELKA} znaků.`, MAX_DELKA);
      const T = tokeny(s), povolene = new Set(promenne);
      let k = 0, uzlu = 0, hloubka = 0, zavorek = 0;
      const pouzite = new Set();
      const dalsi = () => T[k];
      const vezmi = () => T[k++];
      const uzel = () => { if (++uzlu > MAX_UZLU) throw new Chyba('Výraz je příliš složitý.', dalsi().i); };
      const zanor = () => { if (++hloubka > MAX_HLOUBKA) throw new Chyba('Příliš mnoho vnořených závorek nebo operátorů.', dalsi().i); };
      const vynor = () => { hloubka--; };
      const zacinaPrvek = tk => tk.t === 'cislo' || tk.t === 'jmeno' || tk.t === '(';

      function soucet() {
        zanor();
        let a = soucin();
        while (dalsi().t === 'op' && (dalsi().h === '+' || dalsi().h === '-')) {
          const op = vezmi().h, b = soucin(), l = a; uzel();
          a = op === '+' ? (v => l(v) + b(v)) : (v => l(v) - b(v));
        }
        vynor();
        return a;
      }
      function soucin() {
        let a = unarni();
        for (;;) {
          const tk = dalsi();
          if (tk.t === 'op' && (tk.h === '*' || tk.h === '/')) {
            vezmi(); const b = unarni(), l = a; uzel();
            a = tk.h === '*' ? (v => l(v) * b(v)) : (v => l(v) / b(v));
          } else if (zacinaPrvek(tk)) {          // implicitní násobení: 2x, 2(x+1), 3pi
            const b = unarni(), l = a; uzel();
            a = v => l(v) * b(v);
          } else break;
        }
        return a;
      }
      function unarni() {
        const tk = dalsi();
        if (tk.t === 'op' && (tk.h === '-' || tk.h === '+')) {
          vezmi(); zanor(); const a = unarni(); vynor(); uzel();
          return tk.h === '-' ? (v => -a(v)) : a;
        }
        return mocnina();
      }
      function mocnina() {
        const a = prvek();
        if (dalsi().t === 'op' && dalsi().h === '^') {
          vezmi(); zanor(); const b = unarni(); vynor(); uzel();
          return v => Math.pow(a(v), b(v));
        }
        return a;
      }
      function prvek() {
        const tk = vezmi();
        uzel();
        if (tk.t === 'cislo') {
          const h = tk.h;
          if (dalsi().t === 'sep' && dalsi().h === ',' && zavorek === 0 && T[k + 1] && T[k + 1].t === 'cislo')
            throw new Chyba(`Desetinná čárka – pište tečku (${tk.h}.${T[k + 1].h}).`, dalsi().i);
          return () => h;
        }
        if (tk.t === '(') {
          zavorek++; const a = soucet(); zavorek--;
          if (dalsi().t === 'sep') throw new Chyba('Čárka mimo argumenty funkce – desetinná čísla pište s tečkou.', dalsi().i);
          if (dalsi().t !== ')') throw new Chyba('Chybí zavírací závorka „)“.', dalsi().i);
          vezmi(); return a;
        }
        if (tk.t === 'jmeno') {
          const jm = tk.h, mj = jm.toLowerCase();
          if (dalsi().t === '(') {
            if (!Object.prototype.hasOwnProperty.call(FUNKCE, mj)) throw new Chyba(`Neznámá funkce „${jm}“ (povolené: ${SEZNAM_FUNKCI.join(', ')}).`, tk.i);
            const [nmin, nmax, fn] = FUNKCE[mj];
            vezmi(); zavorek++;
            const args = [];
            if (dalsi().t !== ')') {
              args.push(soucet());
              while (dalsi().t === 'sep') { vezmi(); args.push(soucet()); }
            }
            zavorek--;
            if (dalsi().t !== ')') throw new Chyba(`Chybí „)“ za argumenty funkce ${jm}.`, dalsi().i);
            vezmi();
            if (args.length < nmin || args.length > nmax) throw new Chyba(`Funkce ${jm} potřebuje ${nmin === nmax ? nmin : nmin + '–' + nmax} ${nmin === 1 && nmax === 1 ? 'argument' : 'argumenty'}, má ${args.length}.`, tk.i);
            if (args.length === 1) { const a = args[0]; return v => fn(a(v)); }
            if (args.length === 2) { const a = args[0], b = args[1]; return v => fn(a(v), b(v)); }
            return v => fn(...args.map(g => g(v)));
          }
          if (povolene.has(mj) || povolene.has(jm)) { pouzite.add(mj); return v => v; }
          if (Object.prototype.hasOwnProperty.call(KONSTANTY, mj)) { const h = KONSTANTY[mj]; return () => h; }
          if (Object.prototype.hasOwnProperty.call(FUNKCE, mj)) throw new Chyba(`Funkce „${jm}“ potřebuje závorky: ${jm}(…).`, tk.i);
          throw new Chyba(`Neznámé jméno „${jm}“ – ${promenne.length ? `proměnná je jen ${promenne.join(', ')}, ` : ''}konstanty pi a e.`, tk.i);
        }
        if (tk.t === 'konec') throw new Chyba('Výraz nečekaně končí.', tk.i);
        if (tk.t === ')') throw new Chyba('Nadbytečná závorka „)“ nebo chybí výraz.', tk.i);
        throw new Chyba(`Nečekané „${tk.h}“.`, tk.i);
      }
      const f = soucet();
      if (dalsi().t !== 'konec') throw new Chyba(dalsi().t === ')' ? 'Nadbytečná závorka „)“.' : `Nečekané „${dalsi().h}“.`, dalsi().i);
      vysl.f = v => { const h = f(v); return typeof h === 'number' ? h : NaN; };
      vysl.pouzite = [...pouzite];
    } catch (e) {
      if (!(e instanceof Chyba)) throw e;
      vysl.chyba = e.message; vysl.pozice = e.pozice;
    }
    return vysl;
  }
  /** Konstantní výraz (meze rozsahu: „2*pi“, „-3.5“). */
  function hodnota(text) {
    const r = preloz(text, []);
    if (r.chyba) return { h: NaN, chyba: r.chyba, pozice: r.pozice };
    const h = r.f(0);
    return Number.isFinite(h) ? { h, chyba: '' } : { h: NaN, chyba: 'Výsledek není konečné číslo.' };
  }
  /** Text chyby s ukázkou místa: „…sin(x ⟵ Chybí …“. */
  const ukazChybu = (text, r) => (r.chyba ? (r.pozice >= 0 ? `${r.chyba} (znak ${r.pozice + 1}: „${String(text).slice(Math.max(0, r.pozice - 6), r.pozice)}⟨${String(text).slice(r.pozice, r.pozice + 1) || '…'}⟩“)` : r.chyba) : '');

  const API = { preloz, hodnota, ukazChybu, SEZNAM_FUNKCI, MAX_DELKA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.KRIV_VYRAZ = API;
})();
