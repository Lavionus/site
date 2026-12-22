/* Volná místa – Worker: stáhne sadu MPSV proudově (zabalenou ~18 MB, nouzově rozbalenou ~180 MB), sestaví data
   (sestav.js) a uloží je do IndexedDB (uloziste.js). Zapíše i to, které nabídky přibyly od minula.
   Zprávy ven: {nacteno, celkem} | {hotovo, meta, radky, poprve, souhrn} | {chyba}. */
importScripts('sestav.js', 'uloziste.js', 'jadro.js', 'moje.js');

const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ': ' + r.status); return r.json(); });
const jinam = t => Object.assign(new Error(t), { jinam: true });   // jen u těchto chyb má smysl zkusit desetkrát větší rozbalenou sadu
const ROZBALENO = 185e6;   // odhad pro ukazatel, když sadu rozbalí už prohlížeč

/* Server posílá .gz s Content-Encoding: gzip – Chromium ho rozbalí sám, Firefox u application/x-gzip ne.
   Rozhoduje proto obsah (první dva bajty 1f 8b), ne hlavičky. */
async function proud(r, hlas) {
  const cteni = r.body.getReader(), delka = +r.headers.get('content-length') || 0;
  let prvni = await cteni.read(), nacteno = 0, celkem = delka;
  while (!prvni.done && prvni.value.length < 2) {   // první kus může být i jednobajtový
    const dalsi = await cteni.read();
    if (dalsi.done) break;
    const s = new Uint8Array(prvni.value.length + dalsi.value.length);
    s.set(prvni.value); s.set(dalsi.value, prvni.value.length); prvni = { done: false, value: s };
  }
  const zabaleno = !prvni.done && prvni.value[0] === 0x1f && prvni.value[1] === 0x8b;
  if (!zabaleno && delka < ROZBALENO / 3) celkem = ROZBALENO;
  const surovy = new ReadableStream({
    async pull(c) {
      const k = prvni || await cteni.read(); prvni = null;
      if (k.done) { c.close(); return; }
      nacteno += k.value.length; hlas(nacteno, celkem); c.enqueue(k.value);
    },
    cancel: d => cteni.cancel(d),
  });
  if (!zabaleno) return surovy;
  if (typeof DecompressionStream === 'undefined') throw jinam('prohlížeč neumí rozbalit gzip');
  return surovy.pipeThrough(new DecompressionStream('gzip'));
}

async function sada(url, podklady, obce) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw jinam('MPSV odpovědělo ' + r.status);
  const S = PRACE_SESTAV, sestava = S.novy(podklady, obce), vloz = S.delic(), dekoder = new TextDecoder();
  let hlaseno = 0;
  const cteni = (await proud(r, (n, celkem) => { if (n - hlaseno > celkem / 100) { hlaseno = n; postMessage({ nacteno: n, celkem }); } })).getReader();
  for (;;) {
    const { done, value } = await cteni.read();
    if (done) break;
    for (const o of vloz(dekoder.decode(value, { stream: true }))) sestava.pridej(JSON.parse(o));
  }
  if (!vloz.uplne()) throw new Error('stahování skončilo uprostřed');
  const v = sestava.hotovo();
  if (!v.radky.length) throw new Error('v datech MPSV nejsou žádné inzeráty');
  v.meta.verze = PRACE_ULOZISTE.verze(r);
  return v;
}

onmessage = async e => {
  const { zdroje, moje } = e.data;
  try {
    const [podklady, obce] = await Promise.all([json('data/podklady.json'), json('data/obce.json')]);
    let v = null, potiz = null;
    for (const z of zdroje) {
      try { v = await sada(z, podklady, obce); break; } catch (c) { potiz = potiz || c; if (!c.jinam) break; }
    }
    if (!v) throw potiz;
    const { meta, radky, detaily } = v, ted = Date.now();
    const [stare, drive, historie] = await Promise.all(['mista', 'poprve', 'historie'].map(k => PRACE_ULOZISTE.cti(k)));
    if (stare && radky.length < stare.length / 2) throw new Error('sada MPSV je neúplná (' + radky.length + ' inzerátů)');
    const poprve = PRACE_SESTAV.poprve(stare && stare.map(r => r[0]), drive, radky.map(r => r[0]), ted);
    const zapis = { meta, mista: radky, poprve, stav: { verze: meta.verze, kontrola: ted },
      historie: (historie || []).filter(h => h.den !== meta.datum).concat({ den: meta.datum, pocet: meta.pocet, mist: meta.mist }).slice(-400) };
    detaily.forEach((d, i) => { zapis['detail/' + String(i).padStart(2, '0')] = d; });
    await PRACE_ULOZISTE.zapis(zapis);
    const M = moje && moje.hledani.length ? PRACE_JADRO.priprav(meta, radky) : null;
    postMessage({ hotovo: true, meta, radky, poprve, souhrn: M && PRACE_MOJE.souhrn(M, meta, moje, poprve, ted) });
  } catch (chyba) {
    postMessage({ chyba: chyba.message || String(chyba) });
  }
};
