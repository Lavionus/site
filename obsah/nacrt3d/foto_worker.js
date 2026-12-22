/* Z náčrtu do 3D – zpracování fotky mimo hlavní vlákno: narovnání, vektorizace, návrh čísel.
   Zpráva {obr: {data, w, h}, volby, naucene} → {postup} … → {hotovo: {typ, format, obraz, prvky, cisla, texty, hlaseni, chyba, rozliseni}} nebo {chyba, znacky}. */
importScripts('listy.js', 'tahy.js', 'foto.js', 'vektor.js', 'cislice.js');
onmessage = e => {
  const { obr, volby, naucene } = e.data, N = self.N3D;
  try {
    const R = N.narovnejFotku(obr, Object.assign({}, volby, { postup: t => postMessage({ postup: t }) }));
    if (R.chybaText) { postMessage({ chyba: R.chybaText }); return; }
    postMessage({ postup: 'Převádím čáry…' });
    const V = N.vektorizuj(R), cisla = {};
    for (const p of V.prvky) {
      if (p.druh !== 'kota') continue;
      const c = V.cisla[p.id], svisle = Math.abs(p.b[1] - p.a[1]) > Math.abs(p.b[0] - p.a[0]);
      cisla[p.id] = c ? { ramec: c.ramec, tahy: c.tahy, svisle, cteni: N.prectiCislo(c.tahy, { naucene, svisle }) } : { ramec: null, svisle };
    }
    postMessage({ hotovo: { typ: R.typ, format: R.format, obraz: R.obraz, px: R.px, prvky: V.prvky, cisla, texty: V.texty, hlaseni: R.hlaseni.concat(V.hlaseni), rozliseni: R.rozliseni } }, [R.obraz.data.buffer]);
  } catch (x) { postMessage({ chyba: 'Zpracování fotky selhalo: ' + (x && x.message || x) }); }
};
