/* ============================================================
   mramorovani/odkaz.js – papír v odkazu (#m=…) a postup k tisku
   Odkaz nese všechny kroky, ne obrázek: kdo ho otevře, dostane přesně týž papír.
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, M = window.MRAMOR, S = window.MRAMOR_SKLAD, { $, T, cis, esc } = U;
  const b64 = d => { let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const zB64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function proud(data, P, nej) { const c = new Blob([data]).stream().pipeThrough(P).getReader(), v = []; let n = 0; for (;;) { const { value, done } = await c.read(); if (done) break; n += value.length; if (n > nej) { c.cancel().catch(() => {}); throw new Error('velke'); } v.push(value); } const o = new Uint8Array(n); let k = 0; for (const x of v) { o.set(x, k); k += x.length; } return o; }
  /* první znak = způsob: 1 stlačené (deflate-raw), 0 prosté */
  async function doOdkazu(p) { const d = new TextEncoder().encode(JSON.stringify(M.oprav(p))); try { return '1' + b64(await proud(d, new CompressionStream('deflate-raw'), 1e8)); } catch (e) { return '0' + b64(d); } }
  async function zOdkazu(t) { if (!/^[01][\w-]+$/.test(t)) throw new Error('tvar'); const d = zB64(t.slice(1)), o = t[0] === '1' ? await proud(d, new DecompressionStream('deflate-raw'), 8e6) : d, p = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(o)); if (!p || p.format !== 'mramorovani' || !Array.isArray(p.kroky)) throw new Error('format'); return p; }

  async function kopirujOdkaz() {
    const u = location.origin + location.pathname + '#m=' + await doOdkazu(U.p); U.posledniOdkaz = u; const dlouhy = u.length > 8000 ? '\n' + T('Je dlouhý ({n} znaků), některé aplikace ho mohou zkrátit. Jistější je soubor.', { n: cis(u.length, 0) }) : '';
    try { await navigator.clipboard.writeText(u); Dialog.info(T('Odkaz je ve schránce. Otevře přesně týž papír i s postupem.') + dlouhy); } catch (e) { await Dialog.zeptej(T('Zkopírujte odkaz:') + dlouhy, u); }
  }
  /* papír z odkazu se neuloží, dokud ho člověk nezmění; vlastní rozdělaný papír vrátí Zpět */
  async function zAdresy() {
    const m = location.hash.match(/^#m=([\w-]+)/); if (!m) return false; history.replaceState(null, '', location.pathname + location.search);
    try { const p = await zOdkazu(m[1]), moje = U.p.kroky.length && !U.cistyRecept(); await odloz(moje); U.nacti(p, false, true); Dialog.info(moje ? T('Papír z odkazu je otevřený. Vaše rozdělaná práce je v Mých papírech.') : T('Papír z odkazu je otevřený.')); return true; } catch (e) { console.warn(e); Dialog.chyba(T('Odkaz na papír je neúplný. Poproste o něj znovu.')); return false; }
  }
  async function odloz(vlastni) { if (!vlastni) return; const p = JSON.parse(JSON.stringify(U.p)), t = U.podpis(p); try { if ((await S.vse()).some(z => U.podpis(z.projekt) === t)) return; p.nazev = `${T(p.nazev || 'Můj papír')} (${T('rozdělaný')})`.slice(0, 80); await S.zapis(await U.zaznam(p)); } catch (e) { console.warn(e); } }
  addEventListener('hashchange', zAdresy);

  /* ---------- postup k vaničce: obrázek, barvy, kroky s čísly a místem na odškrtnutí ---------- */
  function popisKroku(p, s) {
    const k = p.kroky[s.od], n = s.do - s.od, v = []; const barva = i => T(i === 0 ? 'čirá voda se žlučí' : (p.paleta[i] || {}).nazev || ''), smer = u => T({ 0: 'zleva doprava', 90: 'shora dolů', 180: 'zprava doleva', '-90': 'zdola nahoru' }[Math.round(u)] || 'pod úhlem {u}°', { u: cis(u, 0) });
    if (k.b !== undefined) v.push(barva(k.b)); if (n > 1) v.push(n + ' ×');
    if (k.t === 'kapka') v.push(T('průměr {n} mm', { n: cis(2 * k.r) })); if (k.t === 'hod') v.push(T('kapky kolem {n} mm', { n: cis(2 * k.r) })); if (k.t === 'prstence') v.push(barva(k.b2), T('kruhů: {n}', { n: k.pocet }));
    if (k.t === 'hreben') { v.push(k.mezery ? T('hroty po {n} mm', { n: U.popisMezer(k.mezery) }) : T('hroty po {n} mm', { n: cis(k.roztec) }), T('směr: {s}', { s: smer(k.tah < 0 ? (k.uhel > 0 ? k.uhel - 180 : k.uhel + 180) : k.uhel) })); if (k.zpet) v.push(T('tam a zpět, zpátky mezi stopami')); if (k.rady === 2) v.push(T('dvě řady hrotů')); if (k.vlna) v.push(T('ve vlnovce, výchylka {a} mm, délka {l} mm', { a: cis(Math.abs(k.vlna.a)), l: cis(k.vlna.l) })); }
    if (k.t === 'vir') v.push(T('poloměr {n} mm', { n: cis(k.r) }), k.otacky < 0 ? T('proti směru hodin') : T('po směru hodin'));
    return v.filter(Boolean).join(', ');
  }
  async function tiskPostupu() {
    const p = JSON.parse(JSON.stringify(U.p)), sk = U.skupiny(p).filter(s => !s.skryty); if (!sk.length) return Dialog.info(T('Papír nemá žádné kroky.')); Dialog.info(T('Připravuji tisk…'));
    try {
      const w = Math.round(Math.min(900, 900 * p.sirka / p.vyska)), c = await U.platnoZ(p, { x0: 0, y0: 0, mm: p.sirka / w, w, h: Math.round(w * p.vyska / p.sirka), ss: 2 }), pouz = new Set(); for (const k of p.kroky) if (!k.skryty) for (const b of [k.b, k.t === 'prstence' ? k.b2 : undefined]) if (b !== undefined) pouz.add(b);
      const bar = [...pouz].sort((a, b) => a - b).map(i => { const q = p.paleta[i], pr = { terpentyn: 'terpentýn', olej: 'olej', louh: 'louh a kamenec' }[q.prisada]; return `<span><i style="background:${q.prisada === 'cira' ? '#fff' : q.barva}"></i>${esc(T(i === 0 ? 'čirá voda se žlučí' : q.nazev))}${pr ? ' + ' + esc(T(pr)) : ''}</span>`; }).join('');
      const kr = sk.map(s => { const k = p.kroky[s.od], det = popisKroku(p, s); return `<li><b>${esc(T(U.NAZVY[k.t]))}</b>${det ? ' – ' + esc(det) : ''}${k.popis ? `<br><small>${esc(T(k.popis))}</small>` : ''}</li>`; }).join('');
      U.tiskni(T(p.nazev || 'Můj papír'), 'A4', 'body{font:11pt/1.4 sans-serif;padding:14mm 15mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:18pt;margin:0 0 2mm}img{float:right;width:62mm;max-height:90mm;object-fit:contain;margin:0 0 5mm 6mm}.b span{display:inline-block;margin:0 5mm 1.5mm 0}.b i{display:inline-block;width:5mm;height:5mm;border-radius:50%;border:.2mm solid #555;vertical-align:-1mm;margin-right:1.5mm}ol{padding-left:12mm;margin:4mm 0}li{margin-bottom:2.2mm;break-inside:avoid;position:relative}li::after{content:"";position:absolute;left:-12mm;top:.8mm;width:3.4mm;height:3.4mm;border:.25mm solid #000}small{color:#444;font-size:9.5pt}p{margin:2mm 0}@page{margin:12mm 0}',
        `<img src="${c.toDataURL('image/jpeg', 0.92)}"><h1>${esc(T(p.nazev || 'Můj papír'))}</h1><p>${esc(T('Arch {a} × {b} mm', { a: cis(p.sirka), b: cis(p.vyska) }))}</p><p class="b">${bar}</p><ol>${kr}</ol><p>${esc(T('Papír položte na hladinu a sejměte. Skutečná vana je živější než výpočet: velikost kapek řiďte množstvím žluči a vyzkoušejte si ji na kousku papíru.'))}</p>`);
    } catch (e) { console.error(e); Dialog.chyba(T('Nepovedlo se: {chyba}', { chyba: e.message })); }
  }
  Object.assign(U, { doOdkazu, zOdkazu, kopirujOdkaz, zAdresy, tiskPostupu });
  void $;
})();
