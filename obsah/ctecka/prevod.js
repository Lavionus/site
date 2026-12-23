/* Čtečka knih – převod nahraných souborů (Markdown, TXT, EPUB, MOBI) do formátu čtečky.
   Výsledek: {nazev, autor, kapitoly: [{nazev, md}], obrazky: {jmeno: Blob}, obalka: jmeno|null}.
   md kapitoly = podmnožina, které rozumí KRONIKY_JADRO.rozeber: „# nadpis“, odstavce, *kurzíva*, **tučně**,
   samotná „*“ = předěl, ilustrace ![popis](jmeno) jako samostatný odstavec, a značky „{:…}“ (seznamy, citáty,
   tabulky, podnadpisy, poznámky pod čarou, odkazy – popsané u rozeber), zpětné lomítko na konci řádku = zalomení.
   VERZE = verze převodu; knihy uložené starší verzí nabídne knihovna převést znovu.
   EPUB a MOBI potřebují prohlížeč (DOMParser, DecompressionStream); MD, TXT a PalmDOC jdou i v node. */
(function (koren) {
  'use strict';

  const VERZE = 2;
  const prosty = s => s.replace(/\*\*(.+?)\*\*/gs, '$1').replace(/\*(.+?)\*/gs, '$1').replace(/\{:[^}]*\}/g, '');
  // znaky textu, které by si čtečka vyložila jako značky
  const ocisti = s => s.replace(/\{:/g, '{\u2060:');
  const KOTVY = /\{:# [^}]*\}/g, BLOKOVA = /^(\{:# [^}]*\})*\{:(li|q|h|n|pre|tr|th)\b/;
  const adresaMd = u => u.replace(/[*{}|\s]/g, encodeURIComponent).replace(/\*/g, '%2A');
  const slov = s => (s.match(/\S+/g) || []).length;
  const bezPripony = jm => jm.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '');
  const MAX_SLOV_BEZ_NADPISU = 4000;

  /* ---------- md s nadpisy „# “ → kapitoly ---------- */
  // Nová kapitola začíná nadpisem, pokud ta předchozí už má text; nadpisy hned za sebou
  // („Část první“ + „Kapitola 1“) zůstanou v jedné kapitole. Bez nadpisů se dlouhý text dělí na části.
  // vychozi = název kapitoly bez nadpisu (jen ta první může nadpis nemít); delit = dlouhý text bez nadpisů rozdělit na části
  function naKapitoly(md, { vychozi = 'Úvod', delit = true } = {}) {
    const bloky = md.replace(/\r/g, '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    const kapitoly = [];
    let akt = null;
    for (const b of bloky) {
      const h = /^#\s+/.test(b);
      if (!akt || (h && akt.text)) { akt = { nadpisy: [], bloky: [], text: false }; kapitoly.push(akt); }
      if (h && !akt.text) akt.nadpisy.push(prosty(b.replace(/^#\s+/, '').replace(/\s*\n\s*/g, ' ')));
      else if (!h) akt.text = true;
      akt.bloky.push(b);
    }
    let vysl = kapitoly.filter(k => k.text || k.bloky.length).map(k => ({ nazev: k.nadpisy.join(' · '), bloky: k.bloky }));
    if (delit && vysl.length === 1 && !vysl[0].nazev) vysl = rozdelDlouhy(vysl[0].bloky);
    return vysl.map(k => ({ nazev: k.nazev || vychozi, md: k.bloky.join('\n\n') }));
  }
  function rozdelDlouhy(bloky) {
    const casti = [];
    let akt = [], n = 0;
    for (const b of bloky) {
      akt.push(b); n += slov(b);
      if (n >= MAX_SLOV_BEZ_NADPISU) { casti.push(akt); akt = []; n = 0; }
    }
    if (akt.length) casti.push(akt);
    return casti.map((b, i) => ({ nazev: casti.length > 1 ? 'Část ' + (i + 1) : 'Text', bloky: b }));
  }

  /* ---------- text v neznámém kódování ---------- */
  function dekoduj(u8) {
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));   // Poznámkový blok „Unicode“
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('windows-1250').decode(u8); }   // starší české TXT
  }

  /* ---------- Markdown ---------- */
  // Bloky Markdownu, které čtečka kreslí zvlášť: kód, tabulky, citace, seznamy, poznámky pod čarou a tvrdé zalomení řádku.
  // schovej(text) = zástupka za kód, který další převody nesmějí měnit (vrátí se až na konci)
  function blokyMarkdownu(md, schovej) {
    const radky = md.split('\n'), vysl = [], poznamky = new Map();   // jméno poznámky → {k, cislo}
    for (const x of md.matchAll(/^ {0,3}\[\^([^\]\s]+)\]:/gm)) if (!poznamky.has(x[1])) poznamky.set(x[1], { k: 'p' + (poznamky.size + 1), cislo: 0 });
    let dalsi = 0;
    const odkazy = t => t.replace(/\[\^([^\]\s]+)\]/g, (cely, jm) => {
      const p = poznamky.get(jm);
      if (!p) return cely;
      if (!p.cislo) p.cislo = ++dalsi;
      return `{:p ${p.cislo}|${p.k}}`;
    });
    // dvě mezery nebo zpětné lomítko na konci řádku = zalomení (ne na konci odstavce)
    const zalom = r => r.map((x, i) => i < r.length - 1 ? x.replace(/(?: {2,}|\\)$/, '\\') : x.replace(/(?: +|\\)$/, '')).join('\n');
    const RE_LI = /^([ \t]*)(?:([-+*])|(\d{1,3}[.)]))[ \t]+(?=\S)/, cara = x => /^\s*([-*_])(\s*\1){2,}\s*$/.test(x);
    const bunky = x => x.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '∣'));
    // vnoření seznamu podle odsazení (dvě i čtyři mezery na úroveň)
    let odsazeni = [];
    const uroven = m => {
      const w = m.replace(/\t/g, '    ').length;
      while (odsazeni.length && w < odsazeni[odsazeni.length - 1]) odsazeni.pop();
      if (!odsazeni.length || w > odsazeni[odsazeni.length - 1]) odsazeni.push(w);
      return odsazeni.length;
    };
    let i = 0;
    while (i < radky.length) {
      const x = radky[i];
      const ohr = x.match(/^\s*(```+|~~~+)/);
      if (ohr) {
        const kod = [];
        for (i++; i < radky.length && !radky[i].trim().startsWith(ohr[1]); i++) kod.push(radky[i]);
        i++;
        while (kod.length && !kod[0].trim()) kod.shift();
        while (kod.length && !kod[kod.length - 1].trim()) kod.pop();
        if (kod.length) vysl.push('', '{:pre}' + schovej(kod.join('\n')), '');
        continue;
      }
      if (x.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(radky[i + 1] || '') && radky[i + 1].includes('|')) {
        const n = bunky(x).length, tab = [];
        const pridej = (z, r) => { const b = bunky(r).slice(0, n); while (b.length < n) b.push(''); tab.push('', `{:${z} ${n}}` + b.map(c => `{:td 1}${odkazy(c)}{:/td}`).join('\t')); };
        pridej('th', x);
        for (i += 2; i < radky.length && radky[i].includes('|') && radky[i].trim(); i++) pridej('tr', radky[i]);
        vysl.push(...tab, '');
        continue;
      }
      const def = x.match(/^ {0,3}\[\^([^\]\s]+)\]:[ \t]*(.*)$/);
      if (def) {
        const p = poznamky.get(def[1]), odst = [[def[2]]];
        for (i++; i < radky.length; i++) {   // pokračování: odsazené řádky, nebo řádek hned pod definicí
          const y = radky[i];
          if (!y.trim()) { if (/^( {2,}|\t)\S/.test(radky[i + 1] || '')) { odst.push([]); continue; } break; }
          if (/^ {0,3}\[\^/.test(y) || (!/^( {2,}|\t)/.test(y) && !odst[odst.length - 1].length)) break;
          odst[odst.length - 1].push(y.trim());
        }
        odst.filter(o => o.join('').trim()).forEach((o, n) => vysl.push('', (n ? '{:n}' : `{:# ${p.k}}{:n}{:p# ${p.k}}`) + odkazy(zalom(o)), ''));
        continue;
      }
      if (/^\s{0,3}>/.test(x)) {
        const cit = [];
        for (; i < radky.length && /^\s{0,3}>/.test(radky[i]); i++) cit.push(radky[i].replace(/^\s{0,3}>\s?/, '').replace(/^(\s{0,3}>\s?)+/, ''));
        odsazeni = [];
        for (const o of cit.join('\n').split(/\n\s*\n/)) {
          // odstavec citátu, nadpis uvnitř (tučně) a položky seznamu; řádek bez odrážky patří k předchozímu
          let cast = null;
          const casti = [];
          for (const r of o.split('\n')) {
            const li = !cara(r) && r.match(RE_LI), h = r.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*$/);
            if (li && (li[2] || !cast || cast.li)) casti.push(cast = { li: `{:li ${uroven(li[1])} ${li[3] || '•'}}`, r: [r.slice(li[0].length)] });
            else if (h) { casti.push({ li: '', r: [`**${h[1]}**`] }); cast = null; }
            else if (cast) cast.r.push(cast.li ? r.trim() : r);
            else if (r.trim()) casti.push(cast = { li: '', r: [r] });
          }
          for (const c of casti) vysl.push('', '{:q}' + c.li + odkazy(zalom(c.r)), '');
        }
        continue;
      }
      const li = !cara(x) && x.match(RE_LI);
      // číslovaný řádek uvnitř odstavce („…roku\n1990. Potom“) seznam nezačíná
      if (li && (li[2] || !vysl.length || !vysl[vysl.length - 1].trim() || /^\{:li/.test(vysl[vysl.length - 1]))) {
        const polozka = [x.slice(li[0].length)];
        for (i++; i < radky.length && radky[i].trim() && !RE_LI.test(radky[i]) && !/^\s*(#{1,6}\s|>|```|\[\^)/.test(radky[i]); i++) polozka.push(radky[i].replace(/^\s+/, ''));
        vysl.push('', `{:li ${uroven(li[1])} ${li[3] || '•'}}` + odkazy(zalom(polozka)).replace(/^\[([ xX])\]\s+/, (_, z) => z === ' ' ? '☐ ' : '☑ '), '');
        continue;
      }
      if (x.trim()) odsazeni = [];
      const konec = !(radky[i + 1] || '').trim();
      vysl.push(odkazy(/^\s*#/.test(x) ? x : konec ? x.replace(/(?: {2,}|\\)$/, '') : x.replace(/(?: {2,}|\\)$/, '\\')));
      i++;
    }
    // číslo před text poznámky (pořadí podle prvního odkazu v textu; neodkazovaná poznámka zůstane pod svým jménem)
    return vysl.join('\n').replace(/\{:p# (\w+)\}/g, (_, k) => { for (const [jm, p] of poznamky) if (p.k === k) return (p.cislo || jm) + '. '; return ''; });
  }
  function zMarkdownu(md, jmenoSouboru = 'kniha.md', obrazky = {}) {
    md = md.replace(/\r\n?/g, '\n');
    let nazev = '', autor = '';
    // YAML hlavička (title / author)
    md = md.replace(/^---\n([\s\S]*?)\n---\n/, (_, y) => {
      const t = y.match(/^title:\s*["']?(.+?)["']?\s*$/m), a = y.match(/^author:\s*["']?(.+?)["']?\s*$/m);
      if (t) nazev = t[1]; if (a) autor = a[1];
      return '';
    });
    const kody = [], schovej = t => `\u0002${kody.push(t.replace(/\*/g, '∗').replace(/\n/g, '\\\n')) - 1}\u0002`;
    // odkazy na nadpisy uvnitř souboru („[Obsah](#obsah)“) – kotvu dostane jen nadpis, na který něco vede
    const slugNadpisu = t => prosty(t).replace(/[`*_]/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
    const dekoduj1 = u => { try { return decodeURIComponent(u); } catch (e) { return u; } };
    const cile = new Map();
    for (const x of md.matchAll(/\]\(#([^)\s]+)\)/g)) { const k = dekoduj1(x[1]).toLowerCase(); if (!cile.has(k)) cile.set(k, 'm' + (cile.size + 1)); }
    const nadpisy = new Set([...md.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)].map(x => slugNadpisu(x[1])));
    md = blokyMarkdownu(ocisti(md).replace(/`([^`\n]+)`/g, (c, t, od, cely) => /^\s*```/.test(cely.slice(cely.lastIndexOf('\n', od) + 1)) ? c : schovej(t))
      .replace(/\\([*_`[\]()<>+\-.!~])/g, (_, z) => schovej(z)), schovej)   // „\\*“ = hvězdička, ne značka
      .replace(/^(.+)\n=+\s*$/gm, '# $1').replace(/^([^\n{].*)\n-+\s*$/gm, '## $1')   // nadpisy podtržením
      .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, '\n*\n')                  // vodorovná čára = předěl
      .replace(/^[ \t]*!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)[ \t]*$/gm, '\n![$1]($2)\n')
      .replace(/(^|[^!])\[([^\]^][^\]]*)\]\(\s*<?((?:[^()\s>]|\([^()\s>]*\))*)>?(?:\s+"[^"]*")?\s*\)/g, (_, pred, t, u) => {
        const k = u[0] === '#' && dekoduj1(u.slice(1)).toLowerCase();
        if (k && nadpisy.has(k)) return `${pred}{:a #${cile.get(k)}}${t}{:/a}`;
        return pred + (/^(https?:\/\/|mailto:)/i.test(u) ? `{:a ${adresaMd(u)}}${t}{:/a}` : t);
      })
      .replace(/<br\s*\/?>[ \t]*\n?/gi, '\\\n')
      .replace(/<(https?:\/\/[^>\s]+)>/gi, (_, u) => `{:a ${adresaMd(u)}}${u}{:/a}`)
      .replace(/<(\/?su[pb])>/gi, (_, t) => `{:${t.toLowerCase()}}`)
      .replace(/<[^>]+>/g, '')                                           // HTML značky
      .replace(/&(nbsp|lt|gt|quot|amp);/g, (_, e) => ({ nbsp: '\u00a0', lt: '<', gt: '>', quot: '"', amp: '&' })[e])
      .replace(/(\{:a [^}]*\})|(^|[^\p{L}\p{N}_])__(.+?)__(?![\p{L}\p{N}_])/gu, (c, a, p, t) => a || `${p}**${t}**`)
      .replace(/(\{:a [^}]*\})|(^|[^\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])/gu, (c, a, p, t) => a || `${p}*${t}*`);
    // úroveň kapitol: jediný nejvyšší nadpis = název knihy, kapitoly jsou o úroveň níž
    const urovne = [...md.matchAll(/^(#{1,6})\s+\S/gm)].map(m => m[1].length);
    let kapitolova = urovne.length ? Math.min(...urovne) : 1;
    if (urovne.filter(u => u === kapitolova).length === 1 && urovne.some(u => u === kapitolova + 1)) {
      const t = md.match(new RegExp(`^#{${kapitolova}}\\s+(.+)$`, 'm'));
      if (!nazev) nazev = prosty(t[1].replace(/\s*#+\s*$/, ''));
      md = md.replace(t[0], '');
      kapitolova++;
    }
    md = md.replace(/^(#{1,6})\s+(.+?)\s*#*\s*$/gm, (_, h, t) => {
      const k = cile.get(slugNadpisu(t));
      if (k) { t = `{:# ${k}}` + t; cile.delete(slugNadpisu(t)); }
      return h.length <= kapitolova ? '\n# ' + t + '\n' : '\n{:h ' + Math.min(6, h.length - kapitolova + 1) + '}' + t + '\n';
    });
    // ilustrace jen ty, které uživatel přiložil (podle jména souboru)
    const pouzite = {};
    md = md.replace(/^!\[([^\]]*)\]\(([^)]+)\)$/gm, (cely, popis, src) => {
      const jm = dekoduj1(src).split('/').pop();
      if (!obrazky[jm]) return popis ? popis : '';
      pouzite[jm] = obrazky[jm];
      return `![${popis}](${jm})`;
    });
    md = md.replace(/\u0002(\d+)\u0002/g, (_, n) => kody[n]);
    nazev = nazev.replace(/\u0002(\d+)\u0002/g, (_, n) => kody[n]);
    return { nazev: nazev || bezPripony(jmenoSouboru), autor, kapitoly: naKapitoly(md), obrazky: pouzite, obalka: null };
  }

  /* ---------- nadpisy v prostém textu (TXT, MOBI a EPUB převedené z TXT) ---------- */
  // cisla = i samotné „12“ (v TXT bývá číslo kapitoly, v HTML z PDF číslo stránky)
  const jeNadpis = (s, cisla = true) => s.length <= 80 && (
    /^(kapitola|chapter|část|díl|kniha|book|part)\s+(\d+|[IVXLC]+|[a-zà-ž]+(á|í|ý|é))(?=[\s.,:–-]|$)/i.test(s)   // Kapitola 3, KNIHA PRVNÍ
    || /^(prolog|epilog|předmluva|doslov|úvod|závěr|prologue|epilogue|preface)\b.{0,40}$/i.test(s)
    || /^[IVXLC]{1,7}\.?$/.test(s) || (cisla && /^\d{1,3}\.?$/.test(s))
    || (s === s.toUpperCase() && /\p{Lu}{3}/u.test(s) && !/\d/.test(s) && slov(s) >= 2 && slov(s) <= 10 && !/[.!?…,;:]$/.test(s)));
  const sNadpisy = (bloky, cisla) => bloky.some(b => /^# /.test(b)) ? bloky : bloky.map(b => !BLOKOVA.test(b) && !b.includes('\\\n') && jeNadpis(prosty(b), cisla) ? '# ' + b : b);
  // zástupné hodnoty z převodníků (Calibre: „Unknown“, název = hash) nahradit jménem souboru
  const skutecny = (s, nahrada = '') => !s || /^[0-9a-f]{16,}$/i.test(s.trim()) || /^(unknown|neznámý|windows user|user|administrator|microsoft word\b.*)$/i.test(s.trim()) ? nahrada : s.trim();

  /* ---------- prostý text ---------- */  function zTextu(txt, jmenoSouboru = 'kniha.txt') {
    txt = txt.replace(/\r\n?/g, '\n');
    const odstavce = /\n\s*\n/.test(txt) ? txt.split(/\n\s*\n/) : txt.split('\n');
    const md = sNadpisy(odstavce.map(s => s.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).map(s => ocisti(s).replace(/\*/g, '∗'))).join('\n\n');
    return { nazev: bezPripony(jmenoSouboru), autor: '', kapitoly: naKapitoly(md), obrazky: {}, obalka: null };
  }

  /* ---------- HTML (EPUB, MOBI) → bloky md ---------- */
  const BLOKOVE = new Set('p div section article blockquote li ul ol dd dt dl pre table tr td th figure figcaption header footer aside nav body main center address'.split(' '));
  const PRESKOCIT = new Set(['script', 'style', 'head', 'title', 'noscript']);
  const jeBlok = el => BLOKOVE.has(el.localName.toLowerCase()) || /^h[1-6]$/i.test(el.localName);
  // Odkaz na poznámku pod čarou („¹“, „[3]“, „*“) – ne zpětný odkaz na začátku poznámky a ne běžné číslo (rejstřík, obsah).
  const cisloPozn = a => a.textContent.normalize('NFKC').replace(/\s+/g, '').replace(/^[[({]|[\])}.]$/g, '').replace(/\*/g, '∗').replace(/[{}|]/g, '');
  function jePoznamka(a) {
    const surove = a.textContent.replace(/\s+/g, ''), typ = `${a.getAttribute('epub:type') || a.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || ''} ${a.getAttribute('role') || ''}`;
    if (!surove || surove.length > 6) return false;
    if (/noteref/.test(typ)) return true;
    if (/backlink/.test(typ) || !/^(\d{1,4}|[ivxl]{1,5}|[a-z]|[∗†‡§#]{1,4})$/i.test(cisloPozn(a))) return false;
    if (!(/[¹²³⁰-⁹]/.test(surove) || /^[[(].*[\])]$/.test(surove) || /^[*†‡§]+$/.test(surove) || a.querySelector('sup') || a.closest('sup')
      || /note|pozn|fn|super/i.test((a.getAttribute('class') || '') + ' ' + (a.parentElement && a.parentElement.getAttribute('class') || '')))) return false;
    for (let n = a; n.parentNode && !(n.nodeType === 1 && jeBlok(n)); n = n.parentNode)
      for (let p = n.previousSibling; p; p = p.previousSibling) if (p.nodeType === 1 && jeBlok(p)) break; else if (p.textContent.trim()) return true;
    return false;
  }
  const ZNAKY = {
    decimal: n => n + '.', 'lower-alpha': n => String.fromCharCode(96 + (n - 1) % 26 + 1) + '.', 'upper-alpha': n => String.fromCharCode(64 + (n - 1) % 26 + 1) + '.',
    'lower-roman': n => rimske(n).toLowerCase() + '.', 'upper-roman': n => rimske(n) + '.',
  };
  const rimske = n => { let v = ''; for (const [h, z] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= h) { v += z; n -= h; } return v; };
  const TYP_OL = { a: 'lower-alpha', A: 'upper-alpha', i: 'lower-roman', I: 'upper-roman' };

  // obrazek(src) → jméno uloženého obrázku nebo null
  // volby: cile = Map(id prvku → {k: kotva, pozn: je to poznámka?}), odkaz(href) → „#kotva“ | adresa | null, zacatek = kotva začátku souboru
  // Nadpisy vycházejí jako „{:h 1}“ … „{:h 6}“; co z nich bude kapitola, rozhodne nadpisyKapitol().
  function htmlNaMd(koren, obrazek, volby = {}) {
    const bloky = [], cile = volby.cile || new Map();
    let buf = volby.zacatek ? `{:# ${volby.zacatek}}` : '';
    const ctx = { citat: 0, poznamka: 0, seznam: [], li: null, kod: 0 };
    // co se právě vypíše jako odstavec; samotné kotvy počkají na nejbližší text
    const vyprazdni = nadpis => {
      let t = ctx.kod ? buf.replace(/^\n+|\s+$/g, '') : buf.replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/^[\s]+|[\s]+$/g, '');
      const kotvy = (t.match(KOTVY) || []).join('');
      if (!prosty(t).trim()) { buf = kotvy; return; }
      buf = '';
      if (nadpis) { bloky.push(`{:h ${nadpis}}` + t.replace(/\n/g, ' ')); return; }
      let pred = '';
      if (ctx.poznamka || volby.poznamky && (kotvy.match(/\{:# ([^}]*)\}/g) || []).some(k => volby.poznamky.has(k.slice(4, -1)))) pred += '{:n}';
      if (ctx.citat) pred += '{:q}';
      if (ctx.li) { pred += `{:li ${ctx.seznam.length || 1} ${ctx.li.znak}}`; ctx.li.znak = '\u00a0'; }   // další odstavce položky bez znaku
      if (ctx.kod) pred += '{:pre}';
      // zalomení na začátku a na konci nic neříká; hvězdička sama není předěl
      t = t.replace(/^((?:\{:[^}]*\})*)\s+/, ctx.kod ? '$&' : '$1');
      // dvojité <br> dělí odstavce (e-knihy převedené z textu), pokud by se tím neroztrhla kurzíva nebo odkaz
      const casti = ctx.kod ? [t] : t.split(/\n{2,}/), pocet = (x, re) => (x.match(re) || []).length;
      const cele = casti.length > 1 && casti.every(x => pocet(x, /\*/g) % 2 === 0 && pocet(x, /\{:a /g) === pocet(x, /\{:\/a\}/g));
      for (const x of cele ? casti.filter(Boolean) : [ctx.kod ? t : t.replace(/\n{2,}/g, '\n')]) bloky.push(pred + x.replace(/\n/g, '\\\n'));
    };
    const obal = (n, pred, po = pred) => {
      const od = buf.length;
      projdi(n);
      const uvnitr = buf.slice(od);
      // prvek obsahující odstavce (<b><p>…</p></b>) už buf mezitím vyprázdnil → bez značek
      if (od <= buf.length && buf.slice(0, od) === zac(od) && prosty(uvnitr).trim()) {
        const m = uvnitr.match(/^(\s*)([^]*?)(\s*)$/);
        buf = buf.slice(0, od) + m[1] + pred + m[2] + po + m[3];
      }
    };
    let zaloha = '';
    const zac = od => zaloha.slice(0, od);
    const obalit = (n, pred, po) => { const stara = zaloha; zaloha = buf; obal(n, pred, po); zaloha = stara; };
    const kotva = c => { for (const id of [c.getAttribute('id'), c.localName === 'a' && c.getAttribute('name')]) { const x = id && cile.get(id); if (x) { buf += `{:# ${x.k}}`; return x; } } return null; };

    // datová tabulka → řádky buněk; tabulka kvůli rozvržení stránky (obrázky, dlouhé texty, vnořená) → null
    function tabulka(el) {
      if (el.querySelector('table, img, image, h1, h2, h3')) return null;
      const radky = [], obsazene = [];
      let sloupcu = 0;
      for (const tr of el.querySelectorAll('tr')) {
        const bunky = [];
        let x = 0;
        const zabrane = () => { while (obsazene[x] > 0) { obsazene[x]--; bunky.push({ r: 1, t: '' }); x++; } };
        for (const td of tr.children) {
          if (!/^t[dh]$/i.test(td.localName)) continue;
          zabrane();
          if (td.textContent.length > 400) return null;
          const r = Math.min(20, Math.max(1, parseInt(td.getAttribute('colspan'), 10) || 1)), dolu = Math.min(200, parseInt(td.getAttribute('rowspan'), 10) || 1);
          for (let i = 0; i < r; i++) if (dolu > 1) obsazene[x + i] = dolu - 1;
          const vnitrek = htmlNaMd(td, () => null, { ...volby, zacatek: null }).map(b => b.replace(/^\{:li \d+ ([^}]*)\}/, '$1 ').replace(/^(\{:(h|q|pre|n)[^}]*\})+/, '')).filter(b => b !== '*');
          const id = td.getAttribute('id') && cile.get(td.getAttribute('id'));
          bunky.push({ r, t: (id ? `{:# ${id.k}}` : '') + vnitrek.join('\\\n'), th: /^th$/i.test(td.localName) });
          x += r;
        }
        zabrane();
        const id = tr.getAttribute('id') && cile.get(tr.getAttribute('id'));
        if (id && bunky[0]) bunky[0].t = `{:# ${id.k}}` + bunky[0].t;
        if (bunky.some(b => prosty(b.t).trim())) radky.push(bunky);
        sloupcu = Math.max(sloupcu, x);
      }
      if (sloupcu < 2 || sloupcu > 10 || !radky.length) return null;
      return radky.map((b, i) => {
        const chybi = sloupcu - b.reduce((s, c) => s + c.r, 0);
        for (let k = 0; k < chybi; k++) b.push({ r: 1, t: '' });
        return `{:${i === 0 && b.some(c => c.th) && b.every(c => c.th || !c.t) ? 'th' : 'tr'} ${sloupcu}}` + b.map(c => `{:td ${c.r}}${c.t}{:/td}`).join('\t');
      });
    }

    function projdi(n) {
      for (const c of n.childNodes) {
        if (c.nodeType === 3 || c.nodeType === 4) { const t = ocisti(c.nodeValue).replace(/\*/g, '∗').replace(/\\(?=\s*$)/, '⧵'); buf += ctx.kod ? t.replace(/\r\n?/g, '\n') : t.replace(/\s+/g, z => z.includes('\u00a0') ? '\u00a0' : ' '); continue; }
        if (c.nodeType !== 1) continue;
        const tag = c.localName.toLowerCase().replace(/^.*:/, '');
        if (PRESKOCIT.has(tag)) continue;
        if (/^h[1-6]$/.test(tag)) { vyprazdni(); kotva(c); const kod = ctx.kod; ctx.kod = 0; projdi(c); vyprazdni(+tag[1]); ctx.kod = kod; }
        else if (tag === 'img' || tag === 'image') {
          kotva(c);
          const src = c.getAttribute('src') || c.getAttribute('recindex') || c.getAttribute('href') || c.getAttribute('xlink:href') || c.getAttributeNS && c.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
          const jm = src && obrazek(src);
          if (jm) { vyprazdni(); bloky.push(`![${(c.getAttribute('alt') || '').replace(/[\]\n]/g, ' ').trim()}](${jm})`); }
        } else if (tag === 'hr' || tag === 'pagebreak') { vyprazdni(); bloky.push('*'); }
        else if (tag === 'br') { kotva(c); buf += '\n'; }
        else if (tag === 'table') {
          const radky = tabulka(c);
          vyprazdni(); kotva(c);
          if (radky) { radky[0] = buf + radky[0]; buf = ''; bloky.push(...radky); } else { projdi(c); vyprazdni(); }
        }
        else if (tag === 'a') {
          const cil = volby.odkaz ? volby.odkaz(c) : null;
          kotva(c);
          if (cil && cil[0] === '#' && jePoznamka(c)) {
            for (const d of c.querySelectorAll('[id]')) kotva(d);
            buf = buf.replace(/[ \n]+$/, '') + `{:p ${cisloPozn(c)}|${cil.slice(1)}}`;
          } else if (cil) obalit(c, `{:a ${cil}}`, '{:/a}');
          else projdi(c);
        }
        else if (tag === 'em' || tag === 'i' || tag === 'cite') { kotva(c); obalit(c, '*'); }
        else if (tag === 'strong' || tag === 'b') { kotva(c); obalit(c, '**'); }
        else if ((tag === 'sup' || tag === 'sub') && !ctx.kod) { kotva(c); obalit(c, `{:${tag}}`, `{:/${tag}}`); }
        else if (BLOKOVE.has(tag) || tag === 'svg') {
          vyprazdni();
          const x = kotva(c), pozn = x && x.pozn, stare = { li: ctx.li, seznam: ctx.seznam, kod: ctx.kod };
          if (pozn) ctx.poznamka++;
          if (tag === 'blockquote') ctx.citat++;
          if (tag === 'pre') ctx.kod = 1;
          if (tag === 'ul' || tag === 'ol') {
            const styl = (c.getAttribute('style') || '').match(/list-style(?:-type)?\s*:\s*([a-z-]+)/);
            ctx.seznam = [...ctx.seznam, { n: (parseInt(c.getAttribute('start'), 10) || 1) - 1, znak: tag === 'ul' ? (styl && styl[1] === 'none' ? () => '\u00a0' : () => '•') : ZNAKY[TYP_OL[c.getAttribute('type')] || styl && styl[1]] || (styl && styl[1] === 'none' ? () => '\u00a0' : ZNAKY.decimal) }];
            ctx.li = null;
          } else if (tag === 'li') {
            const s = ctx.seznam[ctx.seznam.length - 1] || { n: 0, znak: () => '•' };
            s.n = parseInt(c.getAttribute('value'), 10) || s.n + 1;
            ctx.li = { znak: s.znak(s.n) };
          }
          projdi(c); vyprazdni();
          Object.assign(ctx, stare);
          if (pozn) ctx.poznamka--;
          if (tag === 'blockquote') ctx.citat--;
        }
        else { kotva(c); projdi(c); }
      }
    }
    projdi(koren);
    vyprazdni();
    // kotva na úplném konci: k poslednímu textu
    if (buf) for (let i = bloky.length - 1; i >= 0; i--) if (bloky[i] !== '*' && !/^!\[/.test(bloky[i])) { bloky[i] += buf; break; }
    // předěl na začátku/konci a zdvojené předěly nic neříkají
    return bloky.filter((b, i) => b !== '*' || (i > 0 && i < bloky.length - 1 && bloky[i - 1] !== '*'));
  }

  /* ---------- které nadpisy začínají kapitolu ---------- */
  const urovenNadpisu = b => { const m = /^\{:h (\d)\}/.exec(b); return m ? +m[1] : 0; };
  const jakoKapitola = b => '# ' + b.replace(/^(\{:# [^}]*\})*\{:h \d\}/, (_, k = '') => k), jakoPodnadpis = (b, u) => b.replace(/^\{:h \d\}/, `{:h ${Math.min(6, Math.max(2, u))}}`);
  // nadpisy, po kterých hned následuje název („Kapitola 3“ + „Návrat domů“), patří do jednoho názvu kapitoly
  const JEN_CISLO = /^((kapitola|chapter|část|díl|kniha|book|part|oddíl)\s+\S+|\S+\s+(kapitola|část|díl|kniha)|\d{1,3}|[IVXLC]+)[.:]?$/i;
  // úroveň kapitol: nejvyšší nadpis, který se v knize opakuje (jediný h1 bývá název knihy)
  function urovenKapitol(bloky) {
    const pocet = Array(7).fill(0);
    bloky.forEach(b => { pocet[urovenNadpisu(b)]++; });
    let u = pocet.findIndex((n, i) => i && n >= 2);
    if (u < 0) u = pocet.findIndex((n, i) => i && n);
    if (u < 0) return 6;
    // jen pár velmi dlouhých kapitol = nejvyšší nadpis jsou „části“ knihy; kapitoly jsou o úroveň níž
    const celkem = bloky.reduce((s, b) => s + slov(prosty(b)), 0);
    let n = pocet.slice(1, u + 1).reduce((a, b) => a + b, 0);
    for (let v = u + 1; v <= 6 && celkem / n > 10000; v++) if (pocet[v] && celkem / (n + pocet[v]) > 800) { u = v; n += pocet[v]; }
    return u;
  }
  // e-knihy, které mají v <blockquote> skoro všechno, jím jen odsazují stránku – citát to není
  const bezOdsazeni = bloky => bloky.filter(b => b.includes('{:q}')).length > bloky.length / 4 ? bloky.map(b => b.replace(/^((?:\{:n\})?)\{:q\}/, '$1')) : bloky;
  // „{:h N}“ → „# “ (kapitola) nebo podnadpis; jeKapitola(blok, index, úroveň) rozhoduje navíc (obsah e-knihy)
  function nadpisyKapitol(bloky, uroven, jeKapitola = () => false) {
    let poCislu = false;
    return bloky.map((b, i) => {
      const u = urovenNadpisu(b);
      if (!u) { if (b !== '*' && !/^!\[/.test(b)) poCislu = false; return b; }
      if (jeKapitola(b, i, u) || (uroven && u <= uroven && /[\p{L}\p{N}]/u.test(prosty(b))) || poCislu) { poCislu = JEN_CISLO.test(prosty(b).trim()); return jakoKapitola(b); }
      if (!/[\p{L}\p{N}]/u.test(prosty(b)) && !b.includes('{:#')) return '*';   // „* * *“ psané jako nadpis = předěl
      poCislu = false;
      return jakoPodnadpis(b, u - (uroven || 1) + 1);
    });
  }
  // Kniha bez jediného názvu kapitoly, kde nadpisy tvoří jen znaky („# # #“, „* * *“): ty kapitoly dělí, dostanou číslo.
  const jeSymbol = b => urovenNadpisu(b) && !/[\p{L}\p{N}]/u.test(prosty(b));
  function symbolyNaKapitoly(bloky) {
    const symbolu = bloky.filter(jeSymbol).length;
    if (symbolu < 2 || bloky.some(b => urovenNadpisu(b) && !jeSymbol(b))) return bloky;
    let n = bloky.findIndex(b => b !== '*' && !/^!\[/.test(b)) === bloky.findIndex(jeSymbol) ? 0 : 1;   // text před prvním znakem je kapitola 1
    return bloky.map(b => jeSymbol(b) ? `{:h 1}${(b.match(KOTVY) || []).join('')}Kapitola ${++n}` : b);
  }
  function parsujXhtml(text) {
    const P = new DOMParser();
    let d = P.parseFromString(text, 'application/xhtml+xml');
    if (d.getElementsByTagName('parsererror').length) d = P.parseFromString(text, 'text/html');
    return d;
  }

  /* ---------- ZIP (čtení, deflate přes DecompressionStream) ---------- */
  function ctiZip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Soubor není platný ZIP/EPUB.');
    const pocet = dv.getUint16(e + 10, true), soubory = new Map();
    let p = dv.getUint32(e + 16, true);
    for (let i = 0; i < pocet && dv.getUint32(p, true) === 0x02014b50; i++) {
      const metoda = dv.getUint16(p + 10, true), velikost = dv.getUint32(p + 20, true);
      const lj = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lk = dv.getUint16(p + 32, true);
      const lh = dv.getUint32(p + 42, true), jmeno = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + lj));
      p += 46 + lj + lx + lk;
      soubory.set(jmeno, async () => {
        const od = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true), data = u8.subarray(od, od + velikost);
        if (metoda === 0) return data;
        if (metoda !== 8) throw new Error('Nepodporovaná komprese v ZIP.');
        return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      });
    }
    return soubory;
  }
  // Totéž nad Blobem/File bez načtení celého souboru (záloha knihovny může mít stovky MB – iPad by kartu shodil):
  // čte se jen konec (adresář) a pak každý soubor zvlášť přes slice.
  async function ctiZipBlob(blob) {
    const kus = async (od, n) => new Uint8Array(await blob.slice(od, od + n).arrayBuffer());
    const zac = Math.max(0, blob.size - 65557), konec = await kus(zac, blob.size - zac);
    const dk = new DataView(konec.buffer);
    let e = konec.length - 22;
    while (e >= 0 && dk.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Soubor není platný ZIP.');
    const pocet = dk.getUint16(e + 10, true), velAdr = dk.getUint32(e + 12, true);
    const adr = await kus(dk.getUint32(e + 16, true), velAdr), dv = new DataView(adr.buffer), soubory = new Map();
    let p = 0;
    for (let i = 0; i < pocet && p + 46 <= adr.length && dv.getUint32(p, true) === 0x02014b50; i++) {
      const metoda = dv.getUint16(p + 10, true), velikost = dv.getUint32(p + 20, true);
      const lj = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lk = dv.getUint16(p + 32, true);
      const lh = dv.getUint32(p + 42, true), jmeno = new TextDecoder().decode(adr.subarray(p + 46, p + 46 + lj));
      p += 46 + lj + lx + lk;
      soubory.set(jmeno, async () => {
        const h = new DataView((await kus(lh, 30)).buffer), od = lh + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        const data = blob.slice(od, od + velikost);
        if (metoda === 0) return new Uint8Array(await data.arrayBuffer());
        if (metoda !== 8) throw new Error('Nepodporovaná komprese v ZIP.');
        return new Uint8Array(await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      });
    }
    return soubory;
  }
  const dekodujUrl = u => { try { return decodeURIComponent(u); } catch (e) { return u; } };
  const relativne = (zaklad, href) => {
    const cesta = zaklad.split('/').slice(0, -1);
    for (const c of dekodujUrl(href.split('#')[0]).split('/')) {
      if (c === '..') cesta.pop(); else if (c && c !== '.') cesta.push(c);
    }
    return cesta.join('/');
  };
  const TYP_OBR = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };
  const typObrazku = jm => TYP_OBR[(jm.split('.').pop() || '').toLowerCase()];

  /* ---------- EPUB ---------- */
  // „Page 12“, „page-1“, „title_page“ (e-knihy převedené z PDF a Wordu) nejsou názvy kapitol
  const nesmyslnyNazev = t => /^(page|strana|str\.?)\s*-?\d+$/i.test(t) || /^[a-z0-9]+([_-][a-z0-9]+)+$/.test(t);
  // OPF/NCX bývají s předponou (<opf:spine>) – hledat podle místního jména v libovolném jmenném prostoru
  async function zEpubu(buf, jmenoSouboru = 'kniha.epub') {
    const zip = ctiZip(buf);
    const text = async jm => { const f = zip.get(jm); if (!f) throw new Error('V EPUB chybí ' + jm); return new TextDecoder().decode(await f()); };
    const kontejner = parsujXhtml(await text('META-INF/container.xml'));
    const opfCesta = kontejner.getElementsByTagNameNS('*', 'rootfile')[0].getAttribute('full-path');
    const opf = parsujXhtml(await text(opfCesta));
    const meta = jm => { const el = opf.getElementsByTagNameNS('*', jm)[0]; return el ? el.textContent.trim() : ''; };
    const manifest = new Map();
    for (const it of opf.getElementsByTagNameNS('*', 'item'))
      manifest.set(it.getAttribute('id'), { href: relativne(opfCesta, it.getAttribute('href')), typ: it.getAttribute('media-type') || '', vlastnosti: it.getAttribute('properties') || '' });
    // názvy kapitol z obsahu (EPUB 3 nav, jinak EPUB 2 NCX)
    const nazvy = new Map();   // soubor nebo soubor#místo → název v obsahu
    const navItem = [...manifest.values()].find(m => /\bnav\b/.test(m.vlastnosti));
    const ncxId = opf.getElementsByTagNameNS('*', 'spine')[0].getAttribute('toc');
    const ncxItem = (ncxId && manifest.get(ncxId)) || [...manifest.values()].find(m => m.typ === 'application/x-dtbncx+xml');
    const pridejNazev = (cil, t) => {
      t = t.replace(/\s+/g, ' ').trim();
      if (cil && t && !nazvy.has(cil) && !nesmyslnyNazev(t)) nazvy.set(cil, t);
    };
    const sMistem = (zaklad, href) => { const [s, m] = String(href || '').split('#'); return relativne(zaklad, s || zaklad.split('/').pop()) + (m ? '#' + dekodujUrl(m) : ''); };
    // vnořená položka je kapitola, jen když vede do jiného souboru než její nadřazená (jinak je to oddíl uvnitř kapitoly)
    const jeOddil = (cil, rodic) => !!rodic && cil.split('#')[0] === rodic.split('#')[0];
    try {
      const nav = navItem && parsujXhtml(await text(navItem.href));
      const toc = nav && [...nav.getElementsByTagNameNS('*', 'nav')].find(n => /toc/.test(n.getAttribute('epub:type') || n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || ''));
      if (toc) {
        const odkazLi = li => [...li.children].find(c => c.localName === 'a');
        for (const a of toc.getElementsByTagNameNS('*', 'a')) {
          const li = a.parentNode && a.parentNode.parentNode && a.parentNode.parentNode.parentNode, rodic = li && li.localName === 'li' && odkazLi(li);
          const cil = sMistem(navItem.href, a.getAttribute('href'));
          if (!jeOddil(cil, rodic && sMistem(navItem.href, rodic.getAttribute('href')))) pridejNazev(cil, a.textContent);
        }
      } else if (ncxItem) {
        const ncx = parsujXhtml(await text(ncxItem.href));
        for (const np of ncx.getElementsByTagNameNS('*', 'navPoint')) {
          const src = x => sMistem(ncxItem.href, x.getElementsByTagNameNS('*', 'content')[0].getAttribute('src'));
          const cil = src(np), t = np.getElementsByTagNameNS('*', 'text')[0];
          if (t && !jeOddil(cil, np.parentNode.localName === 'navPoint' && [...np.parentNode.children].filter(c => c.localName === 'content').map(c => sMistem(ncxItem.href, c.getAttribute('src')))[0])) pridejNazev(cil, t.textContent);
        }
      }
    } catch (e) { /* obsah je jen pro názvy – bez něj se vezmou nadpisy z textu */ }
    // obálka
    let obalkaHref = null;
    const obalkaMeta = [...opf.getElementsByTagNameNS('*', 'meta')].find(m => m.getAttribute('name') === 'cover');
    const obalkaItem = [...manifest.values()].find(m => /cover-image/.test(m.vlastnosti)) || (obalkaMeta && manifest.get(obalkaMeta.getAttribute('content')));
    if (obalkaItem && /^image\//.test(obalkaItem.typ)) obalkaHref = obalkaItem.href;

    const obrazky = {}, jmenaObr = new Map();
    const pridejObrazek = async href => {
      if (jmenaObr.has(href)) return jmenaObr.get(href);
      const f = zip.get(href), typ = typObrazku(href);
      if (!f || !typ) return null;
      let jm = href.split('/').pop().replace(/[^\w.-]+/g, '_');
      while (obrazky[jm]) jm = '_' + jm;
      obrazky[jm] = new Blob([await f()], { type: typ });
      jmenaObr.set(href, jm);
      return jm;
    };
    /* 1. průchod: soubory v pořadí čtení a cíle odkazů (poznámky, místa v textu, kapitoly z obsahu) */
    const dokumenty = [];
    for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
      const it = manifest.get(ref.getAttribute('idref'));
      if (!it || !/html|xml/.test(it.typ) || !zip.get(it.href) || it === navItem) continue;   // obsah e-knihy má čtečka vlastní
      dokumenty.push({ href: it.href, dok: parsujXhtml(await text(it.href)) });
    }
    const vKnize = new Set(dokumenty.map(d => d.href)), cile = new Map();
    const pridejCil = (cil, pozn) => { const x = cile.get(cil) || { k: 'k' + (cile.size + 1), pozn: false }; x.pozn = x.pozn || !!pozn; cile.set(cil, x); return x.k; };
    const hrefA = a => a.getAttribute('href') || a.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
    const adresa = (href, h, zaloz) => {
      if (/^(https?:\/\/|mailto:)/i.test(h)) return adresaMd(h);
      if (!h || /^[a-z][a-z0-9+.-]*:/i.test(h)) return null;
      const cil = sMistem(href, h);
      return vKnize.has(cil.split('#')[0]) ? '#' + (zaloz ? zaloz(cil) : (cile.get(cil) || {}).k) : null;
    };
    for (const { href, dok } of dokumenty)
      for (const a of dok.getElementsByTagNameNS('*', 'a')) adresa(href, hrefA(a), cil => pridejCil(cil, cil.includes('#') && jePoznamka(a)));
    const zObsahuKotvy = new Map();   // kotva → název z obsahu (kapitola začínající uprostřed souboru)
    for (const [cil, t] of nazvy) if (cil.includes('#') && vKnize.has(cil.split('#')[0])) zObsahuKotvy.set(pridejCil(cil), t);
    const poznamky = new Set([...cile.values()].filter(c => c.pozn).map(c => c.k));

    /* 2. průchod: text */
    const kapitoly = [], casti = [];
    for (const { href, dok } of dokumenty) {
      // obrázky se načtou dopředu (htmlNaMd je synchronní)
      for (const el of dok.querySelectorAll('img, image')) {
        const src = el.getAttribute('src') || el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
        if (src && !/^data:/.test(src)) await pridejObrazek(relativne(href, src));
      }
      const mista = new Map([...cile].filter(([c]) => c.startsWith(href + '#')).map(([c, x]) => [c.slice(href.length + 1), x]));
      const bloky = htmlNaMd(dok.body || dok.documentElement, src => jmenaObr.get(relativne(href, src)) || null,
        { cile: mista, poznamky, zacatek: (cile.get(href) || {}).k, odkaz: a => adresa(href, hrefA(a)) });
      const textove = bloky.filter(b => !/^!\[/.test(b) && b !== '*');
      // stránka jen s obálkou nebo prázdná stránka do čtení nepatří
      if (!textove.length && (!bloky.length || bloky.every(b => b.includes(`](${jmenaObr.get(obalkaHref)})`)) || !casti.length)) continue;
      casti.push({ href, bloky, textove });
    }
    // Kapitoly podle obsahu e-knihy; když obsah chybí nebo je zjevně neúplný, podle úrovně nadpisů.
    const odsazeni = bezOdsazeni(casti.flatMap(c => c.bloky)).every(b => !b.includes('{:q}'));
    if (odsazeni) casti.forEach(c => { c.bloky = c.bloky.map(b => b.replace('{:q}', '')); });
    if (nazvy.size < 2) {
      const cisla = symbolyNaKapitoly(casti.flatMap(c => c.bloky));
      let od = 0;
      casti.forEach(c => { c.bloky = cisla.slice(od, od += c.bloky.length); });
    }
    const vse = casti.flatMap(c => c.bloky), uroven = urovenKapitol(vse);
    const hlavnich = vse.filter(b => urovenNadpisu(b) && urovenNadpisu(b) <= uroven).length;
    const mistaVTextu = new Set(vse.flatMap(b => [...b.matchAll(/\{:# ([^}]*)\}/g)].map(m => m[1])));
    const vObsahu = [...nazvy.keys()].filter(c => vKnize.has(c.split('#')[0]) && (!c.includes('#') || mistaVTextu.has(cile.get(c).k))).length;
    const podleObsahu = vObsahu >= 2 && vObsahu >= hlavnich / 2;
    const stejny = (a, b) => { const n = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); return n(a) === n(b); };
    for (const { href, bloky: surove, textove } of casti) {
      const zObsahu = nazvy.get(href);
      let bloky = surove, text0 = false;
      if (podleObsahu) {
        // místo z obsahu na odstavci bez nadpisu: odstavec je sám názvem, nebo se název vloží před něj
        bloky = surove.flatMap(b => {
          if (urovenNadpisu(b)) return [b];
          const k = [...b.matchAll(/\{:# ([^}]*)\}/g)].map(m => m[1]).find(x => zObsahuKotvy.has(x));
          if (!k) return [b];
          const t = zObsahuKotvy.get(k);
          return !BLOKOVA.test(b) && stejny(prosty(b), t) ? ['{:h 1}' + b.replace(/\\\n/g, ' ')] : ['{:h 1}{:# ' + k + '}' + ocisti(t).replace(/\*/g, '∗'), b.replace(`{:# ${k}}`, '')];
        });
        const prvni = bloky.findIndex(b => urovenNadpisu(b));
        text0 = bloky.slice(0, Math.max(0, prvni)).some(b => b !== '*' && !/^!\[/.test(b));
        bloky = nadpisyKapitol(bloky, 0, (b, i, u) => (i === prvni && !text0 && (!!zObsahu || u <= uroven)) || [...b.matchAll(/\{:# ([^}]*)\}/g)].some(m => zObsahuKotvy.has(m[1])));
        // nadpis opakující název z obsahu až za úvodním citátem se v textu nezdvojí
        if (zObsahu && text0 && prvni >= 0 && stejny(prosty(bloky[prvni]), zObsahu) && !/^# /.test(bloky[prvni])) bloky = bloky.filter((b, i) => i !== prvni).map((b, i) => i ? b : (surove[prvni].match(KOTVY) || []).join('') + b);
      } else bloky = nadpisyKapitol(bloky, uroven);
      bloky = sNadpisy(bloky, false);
      // Jeden soubor může nést víc kapitol (dělí se podle nadpisů). Text bez nadpisu i bez položky v obsahu
      // je pokračování předchozí kapitoly (e-knihy dělené po stránkách), jinak dostane název z obsahu.
      const kratky = textove[0] && !/^# /.test(bloky[0]) && !BLOKOVA.test(textove[0]) && slov(prosty(textove[0])) <= 8 && prosty(textove[0]).length <= 60 ? prosty(textove[0]).replace(/\\\n/g, ' ') : '';
      for (const c of naKapitoly(bloky.join('\n\n'), { vychozi: '', delit: false })) {
        if (!c.nazev && !zObsahu && kapitoly.length) { kapitoly[kapitoly.length - 1].md += '\n\n' + c.md; continue; }
        let nazev = c.nazev || zObsahu || kratky;
        const vlastni = !nazev || nesmyslnyNazev(nazev);
        if (vlastni) nazev = 'Kapitola ' + (kapitoly.length + 1);
        kapitoly.push({ nazev, md: /^# /.test(c.md) || (nazev === kratky && !vlastni) ? c.md : '# ' + ocisti(nazev).replace(/\*/g, '∗') + '\n\n' + c.md });
      }
    }
    if (!kapitoly.length) throw new Error('V EPUB jsem nenašel žádný text.');
    const obalka = obalkaHref ? await pridejObrazek(obalkaHref) : null;
    // série: Calibre (meta calibre:series) nebo EPUB 3 (belongs-to-collection + group-position)
    const metaJm = jm => { const el = [...opf.getElementsByTagNameNS('*', 'meta')].find(m => m.getAttribute('name') === jm); return el ? el.getAttribute('content') : ''; };
    const kolekce = [...opf.getElementsByTagNameNS('*', 'meta')].find(m => m.getAttribute('property') === 'belongs-to-collection');
    const pozice = kolekce && kolekce.getAttribute('id') && [...opf.getElementsByTagNameNS('*', 'meta')].find(m => m.getAttribute('property') === 'group-position' && m.getAttribute('refines') === '#' + kolekce.getAttribute('id'));
    const serie = (metaJm('calibre:series') || (kolekce ? kolekce.textContent : '')).trim();
    const dil = parseFloat(metaJm('calibre:series_index') || (pozice ? pozice.textContent : '')) || null;
    return { nazev: skutecny(meta('title'), bezPripony(jmenoSouboru)), autor: skutecny(meta('creator')), kapitoly, obrazky, obalka, serie, dil: serie ? dil : null };
  }

  /* ---------- MOBI (PalmDOC / bez komprese) ---------- */
  function palmdoc(src) {
    const out = new Uint8Array(src.length * 8);
    let o = 0;
    for (let i = 0; i < src.length;) {
      const c = src[i++];
      if (c >= 1 && c <= 8) { for (let k = 0; k < c && i < src.length; k++) out[o++] = src[i++]; }
      else if (c < 0x80) out[o++] = c;
      else if (c >= 0xC0) { out[o++] = 32; out[o++] = c ^ 0x80; }
      else {
        const x = (c << 8) | src[i++], vzd = (x >> 3) & 0x7FF, del = (x & 7) + 3;
        for (let k = 0; k < del; k++) { out[o] = out[o - vzd]; o++; }
      }
    }
    return out.subarray(0, o);
  }
  // konec textového záznamu nese doplňková data (podle příznaků v hlavičce) – odříznout
  function delkaPrivesku(z, priznaky) {
    let n = 0;
    for (let f = priznaky >> 1; f; f >>= 1) {
      if (!(f & 1)) continue;
      let vysl = 0, bit = 0, p = z.length - n;
      while (p > 0) {
        const v = z[--p];
        vysl |= (v & 0x7F) << bit; bit += 7;
        if ((v & 0x80) || bit >= 28) break;
      }
      n += vysl;
    }
    if (priznaky & 1) n += (z[z.length - n - 1] & 3) + 1;
    return n;
  }
  function typBajtu(d) {
    if (d[0] === 0xFF && d[1] === 0xD8) return 'image/jpeg';
    if (d[0] === 0x89 && d[1] === 0x50) return 'image/png';
    if (d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46) return 'image/gif';
    if (d[0] === 0x42 && d[1] === 0x4D) return 'image/bmp';
    return null;
  }
  // Starší české MOBI/PRC hlásí kódování 1252, ale text je ve windows-1250 (ě, ř by vyšly jako ì, ø).
  // ě (0xEC) a ř (0xF8) jsou v češtině časté, ì a ø v západních jazycích vzácné; å, æ (0xE5, 0xE6) prozradí skandinávštinu.
  function jeCp1250(u8) {
    let cz = 0, sk = 0;
    for (let i = 0; i < u8.length; i++) { const b = u8[i]; if (b === 0xEC || b === 0xF8) cz++; else if (b === 0xE5 || b === 0xE6) sk++; }
    return cz >= 20 && cz > 4 * sk;
  }
  function mobiText(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const typ = new TextDecoder('latin1').decode(u8.subarray(60, 68));
    if (!/^(BOOKMOBI|TEXtREAd)$/.test(typ)) throw new Error('Soubor není kniha MOBI.');
    const pocet = dv.getUint16(76), zaz = i => dv.getUint32(78 + i * 8);
    const zaznam = i => u8.subarray(zaz(i), i + 1 < pocet ? zaz(i + 1) : u8.length);
    const r0 = zaznam(0), d0 = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);
    const komprese = d0.getUint16(0), textZaz = d0.getUint16(8), sifra = d0.getUint16(12);
    if (sifra) throw new Error('Kniha je chráněná DRM – takovou čtečka otevřít nemůže.');
    if (komprese !== 1 && komprese !== 2) throw new Error('Tento MOBI používá kompresi HUFF/CDIC, kterou čtečka neumí. Převeďte ho na EPUB (např. v Calibre).');
    const jeMobi = r0.length > 20 && new TextDecoder('latin1').decode(r0.subarray(16, 20)) === 'MOBI';
    let kodovani = 1252, nazev = '', autor = '', prvniObr = 0, obalkaIdx = -1, priznaky = 0;
    const nazevB = [], autorB = [];   // bajty metadat – dekódují se až se známým kódováním textu
    if (jeMobi) {
      const hl = d0.getUint32(20);
      kodovani = d0.getUint32(28);
      const no = d0.getUint32(84), nd = d0.getUint32(88);
      nazevB.push(r0.subarray(no, no + nd));
      prvniObr = d0.getUint32(108);
      if (hl >= 0xE4) priznaky = d0.getUint16(16 + 0xE2);
      if (d0.getUint32(128) & 0x40) {
        let p = 16 + hl;
        const exth = new TextDecoder('latin1').decode(r0.subarray(p, p + 4)) === 'EXTH';
        const n = exth ? d0.getUint32(p + 8) : 0;
        p += 12;
        for (let i = 0; i < n; i++) {
          const t = d0.getUint32(p), l = d0.getUint32(p + 4), data = r0.subarray(p + 8, p + l);
          if (t === 100) autorB.push(data);
          if (t === 503) nazevB.splice(0, nazevB.length, data);
          if (t === 201) obalkaIdx = new DataView(data.buffer, data.byteOffset, 4).getUint32(0);
          p += l;
        }
      }
    } else nazev = new TextDecoder('latin1').decode(u8.subarray(0, 32)).replace(/\0.*$/s, '');
    const casti = [];
    for (let i = 1; i <= textZaz && i < pocet; i++) {
      let z = zaznam(i);
      z = z.subarray(0, z.length - delkaPrivesku(z, priznaky));
      casti.push(komprese === 2 ? palmdoc(z) : z);
    }
    const vse = new Uint8Array(casti.reduce((s, c) => s + c.length, 0));
    let o = 0; for (const c of casti) { vse.set(c, o); o += c.length; }
    const dek = new TextDecoder(kodovani === 65001 ? 'utf-8' : jeCp1250(vse) ? 'windows-1250' : 'windows-1252');
    // odkazy uvnitř knihy (poznámky, obsah) vedou na bajtové místo v textu: filepos=0000012345 → <a id="fp12345">
    const mista = new Set();
    for (const m of new TextDecoder('latin1').decode(vse).matchAll(/filepos=["']?0*(\d+)/gi)) mista.add(+m[1]);
    let text = '', odkud = 0;
    for (const x of [...mista].sort((a, b) => a - b)) {
      if (x <= odkud || vse[x] !== 0x3C) continue;   // jen začátek značky – jinak by se roztrhl znak nebo značka
      text += dek.decode(vse.subarray(odkud, x)) + `<a id="fp${x}"></a>`;
      odkud = x;
    }
    text += dek.decode(vse.subarray(odkud));
    if (nazevB.length) nazev = dek.decode(nazevB[0]);
    autor = autorB.map(b => dek.decode(b)).join(', ');
    // obrázky: záznamy od prvniObr, v HTML <img recindex="00001"> (číslováno od 1)
    const obrazky = {};
    if (prvniObr && prvniObr < pocet) {
      for (let i = prvniObr, n = 1; i < pocet; i++, n++) {
        const d = zaznam(i), t = typBajtu(d);
        if (!t) continue;   // FLIS, FCIS, RESC… – pořadí čísel ale počítají
        obrazky[n] = { data: d, typ: t };
      }
    }
    return { text, nazev, autor, obrazky, obalka: obalkaIdx >= 0 ? obalkaIdx + 1 : null, html: jeMobi || /<(p|html|body)\b/i.test(text) };
  }
  function zMobi(buf, jmenoSouboru = 'kniha.mobi') {
    const m = mobiText(buf);
    const obrazky = {}, jmeno = n => {
      const o = m.obrazky[+n];
      if (!o) return null;
      const jm = 'obr' + String(n).padStart(4, '0') + '.' + o.typ.split('/')[1];
      if (!obrazky[jm]) obrazky[jm] = new Blob([o.data], { type: o.typ });
      return jm;
    };
    const nazev = skutecny(m.nazev, bezPripony(jmenoSouboru)), autor = skutecny(m.autor);
    if (!m.html) return { ...zTextu(m.text, jmenoSouboru), nazev, autor };
    const P = new DOMParser(), bloky = [], cile = new Map();
    const kusy = m.text.split(/<mbp:pagebreak[^>]*>/i).map(kus => P.parseFromString(kus, 'text/html').body);
    const cil = a => { const f = a.getAttribute('filepos'); return f && /^\d+$/.test(f) ? 'fp' + +f : null; };
    for (const el of kusy) for (const a of el.querySelectorAll('a[filepos]')) {
      const c = cil(a);
      if (!c) continue;
      const x = cile.get(c) || { k: 'k' + (cile.size + 1), pozn: false };
      x.pozn = x.pozn || jePoznamka(a);
      cile.set(c, x);
    }
    const poznamky = new Set([...cile.values()].filter(c => c.pozn).map(c => c.k));
    const odkaz = a => { const c = cil(a), h = a.getAttribute('href') || ''; return c ? '#' + cile.get(c).k : /^(https?:\/\/|mailto:)/i.test(h) ? adresaMd(h) : null; };
    for (const el of kusy) {
      bloky.push(...htmlNaMd(el, src => {
        if (/^\d+$/.test(src)) return jmeno(src);
        const kf8 = src.match(/kindle:embed:([0-9A-V]{4})/i);   // AZW3/KF8: číslo v base32
        return kf8 ? jmeno(parseInt(kf8[1], 32)) : null;
      }, { cile, poznamky, odkaz }));
    }
    // stránkové zlomy MOBI často padnou doprostřed kapitoly – kapitoly se dělí jen podle nadpisů
    const obalka = m.obalka ? jmeno(m.obalka) : null;
    const deleni = symbolyNaKapitoly(bezOdsazeni(bloky).filter(b => !obalka || b !== `![](${obalka})`));
    const text = sNadpisy(nadpisyKapitol(deleni, urovenKapitol(deleni)), false);
    return { nazev, autor, kapitoly: naKapitoly(text.join('\n\n')), obrazky, obalka };
  }

  /* ---------- série z názvu: „Hříšní lidé - 11 Pečeť smrti“, „Vampýra 02 Moloch“, „Ulldart 3 - Znamení…“ ---------- */
  function serieZNazvu(nazev) {
    const t = String(nazev || '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    const vzory = [
      /^(.{3,}?)\s*[-–]\s*0?(\d{1,2})\.?\s*[-–:.]?\s+(\S.*)$/u,     // Série - 11 Název
      /^(.{3,}?)\s+0?(\d{1,2})\.?\s*[-–:]\s*(\S.*)$/u,              // Série 3 - Název
      /^(.{3,}?)\s+0?(\d{1,2})\.?\s+(\p{Lu}.*)$/u,                   // Série 02 Název / Série 5. Název
    ];
    for (const v of vzory) {
      const m = t.match(v);
      if (m && !/\d$/.test(m[1]) && /\p{L}{3}/u.test(m[1])) return { serie: m[1].replace(/[\s,.:–-]+$/, ''), dil: +m[2], nazev: m[3] };
    }
    return null;
  }

  /* ---------- český text už jednou špatně převedený (cp1250 čtené jako 1252 a uložené v UTF-8): „nìkam“, „poøídil“ ---------- */
  const MOJIBAKE = { 'ì': 'ě', 'ø': 'ř', 'ù': 'ů', 'è': 'č', 'ò': 'ň', 'ï': 'ď', 'Ì': 'Ě', 'Ø': 'Ř', 'Ù': 'Ů', 'È': 'Č', 'Ò': 'Ň', 'Ï': 'Ď' };
  const jeMojibake = t => { const z = (t.match(/[ìø]/g) || []).length; return z >= 20 && z > 4 * (t.match(/[ěř]/g) || []).length; };
  // řídicí znaky C1 (U+0080–U+009F) v textu nebývají – jsou to bajty windows-1250/1252 („už“ jako „u\u009e“, uvozovky \u0084 \u0093)
  let dek1250;
  const opravC1 = t => String(t || '').replace(/[\u0080-\u009f]/g, z => (dek1250 = dek1250 || new TextDecoder('windows-1250')).decode(Uint8Array.of(z.charCodeAt(0))));
  const opravMojibake = t => opravC1(String(t || '').replace(/[ìøùèòïÌØÙÈÒÏ]/g, z => MOJIBAKE[z]));

  /* ---------- vstup: soubory z <input type=file> nebo přetažení ---------- */
  const PRIPONY = /\.(md|markdown|txt|text|epub|mobi|prc|azw|azw3)$/i;
  // odkaz na místo, které v knize není (vadná e-kniha) → jen text; kotvy, na které nic nevede, pryč
  function bezMrtvychOdkazu(kapitoly) {
    const sber = re => new Set(kapitoly.flatMap(c => [...c.md.matchAll(re)].map(m => m[1])));
    const kotvy = sber(/\{:# ([^}]*)\}/g), cile = sber(/\{:(?:p [^}|]*\||a #)([^}]*)\}/g);
    return kapitoly.map(c => ({ ...c, md: c.md
      .replace(/\{:p ([^}|]*)\|([^}]*)\}/g, (z, cislo, k) => kotvy.has(k) ? z : `{:sup}${cislo}{:/sup}`)
      .replace(/\{:a #([^}]*)\}(.*?)\{:\/a\}/gs, (z, k, t) => kotvy.has(k) ? z : t)
      .replace(/\{:# ([^}]*)\}/g, (z, k) => cile.has(k) ? z : '') }));
  }
  // jeden soubor knihy → kniha; obr = {jméno: File} obrázky přiložené k Markdownu (použijí se jako ilustrace)
  async function nactiSoubor(f, obr = {}) {
    const pr = f.name.split('.').pop().toLowerCase();
    let k;
    if (pr === 'epub') k = await zEpubu(await f.arrayBuffer(), f.name);
    else if (/^(mobi|prc|azw|azw3)$/.test(pr)) k = zMobi(await f.arrayBuffer(), f.name);
    else {
      const t = dekoduj(new Uint8Array(await f.arrayBuffer()));
      k = /^(md|markdown)$/.test(pr) ? zMarkdownu(t, f.name, obr) : zTextu(t, f.name);
    }
    if (!k.kapitoly.length) throw new Error('Soubor neobsahuje žádný text.');
    const oprava = jeMojibake(k.kapitoly.map(c => c.md).join('\n')) ? opravMojibake : opravC1;
    k.kapitoly = bezMrtvychOdkazu(k.kapitoly).map(c => ({ nazev: oprava(c.nazev), md: oprava(c.md) }));
    k.nazev = oprava(k.nazev); k.autor = oprava(k.autor || '');
    return { ...k, format: pr === 'markdown' ? 'md' : pr === 'text' ? 'txt' : pr, soubor: f.name, velikost: f.size };
  }
  const obrazkyZeSouboru = soubory => { const obr = {}; for (const f of soubory) if (typObrazku(f.name)) obr[f.name] = f; return obr; };
  async function nactiSoubory(soubory) {
    const obr = obrazkyZeSouboru(soubory), vysl = [];
    for (const f of soubory) {
      if (!PRIPONY.test(f.name)) continue;
      try { vysl.push(await nactiSoubor(f, obr)); } catch (e) { vysl.push({ chyba: e.message || String(e), soubor: f.name }); }
    }
    return vysl;
  }

  const API = { VERZE, serieZNazvu, nactiSoubor, obrazkyZeSouboru, typObrazku, naKapitoly, jeNadpis, zMarkdownu, zTextu, zEpubu, zMobi, mobiText, jeCp1250, jeMojibake, opravMojibake, opravC1, palmdoc, delkaPrivesku, ctiZip, ctiZipBlob, htmlNaMd, nactiSoubory, dekoduj, PRIPONY, slov, prosty, symbolyNaKapitoly };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else koren.CTECKA_PREVOD = API;
})(this);
