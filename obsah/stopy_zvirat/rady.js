/* ============================================================
   stopy_zvirat/rady.js – co dělat u nebezpečných zvířat a mláďat, co kdy v roce na stopách uvidíte (bez DOM)
   RADY[druh | 'mladata'] = {nadpis, kratce, kroky, zd: [[název, odkaz]]}    SEZONA[druh][obdobi] = [váha, věta, zdroj]
   Ověřeno 31. prosince 2026.
   ============================================================ */
(function () {
  'use strict';
  const RADY = {
    medved: { nadpis: 'Čerstvá stopa medvěda: vraťte se', kratce: 'Nechoďte po stopě a neutíkejte.',
      kroky: ['Po stopě nechoďte, vraťte se cestou, kterou jste přišli, a mluvte nahlas.', 'Uvidíte-li medvěda a on o vás ví: odvraťte se, mluvte klidným hlasem a pomalu se vzdalujte. Neutíkejte a nedívejte se mu zpříma do očí.', 'Neví-li o vás, tiše odejděte.', 'Psa mějte na vodítku.', 'Nález napište na medved@aopk.gov.cz.'],
      zd: [['AOPK ČR, Beskydy: výskyt medvěda (srpen 2026)', 'https://beskydy.aopk.gov.cz/-/vyskyt-medveda-srpen-2026']] },
    vlk: { nadpis: 'Setkání s vlkem: klid a odstup', kratce: 'Neutíkejte, psa mějte na vodítku.',
      kroky: ['Vlk většinou odběhne sám. Zůstaňte v klidu a nepřibližujte se k němu.', 'Když neodběhne: pomalu couvejte čelem k němu, neutíkejte a dělejte hluk.', 'Když se přibližuje, zvedněte ruce, mávejte a něco po něm hoďte.', 'Nikdy ho nekrmte. Psa veďte na vodítku, vlk ho bere jako vetřelce.'],
      zd: [['AOPK ČR a ČZU: Setkání s vlkem (2019)', 'http://npcs.cz/sites/default/files/190624_setkani_s_vlkem_aopk_web.pdf']] },
    prase: { nadpis: 'Divočák: nechte mu cestu k úniku', kratce: 'K selatům se nepřibližujte.',
      kroky: ['Odejděte tiše a pomalu nejkratší cestou zpátky, neutíkejte a nezahánějte ho.', 'Nestůjte mu v cestě k úniku.', 'Bachyně se selaty je brání: hned ustupte.', 'Psa mějte na vodítku.'],
      zd: [['Krčák žije: Potkali jste divočáka? Jak se chovat', 'https://www.krcakzije.cz/aktualita/potkali-jste-v-krcaku-divocaka-jak-se-chovat-pri-setkani.html']] },
    mladata: { nadpis: 'Našli jste mládě? Nesahejte na něj a odejděte', kratce: 'Srnče ani zajíček opuštění nejsou.',
      kroky: ['Klidně ležící mládě v trávě čeká na matku, i když ji nevidíte. Nechte ho na místě, vaše blízkost ho ohrožuje.', 'Odejděte a odveďte psa.', 'Ke zraněnému nebo zmateně pobíhajícímu zvířeti, i když si nejste jistí, volejte Národní síť záchranných stanic: tel. 774 155 155, denně 7–22 hodin.'],
      zd: [['Zvíře v nouzi: Zbytečně zachráněných mláďat zajíců i srnců ubývá (2025)', 'https://www.zvirevnouzi.cz/novinky/zbytecne-zachranenych-mladat-zajicu-i-srncu-ubyva-jde-o-zodpovednejsi-pristup-verejnosti/']] },
  };
  /** Druhy, u kterých se připomene mládě: jejich mláďata lidé nejčastěji zbytečně „zachraňují“. */
  const MLADATA_U = ['srnec', 'zajic', 'jelen', 'danek'];
  const ROZ = ['Český rozhlas Dvojka: Jak žijí divoká zvířata v zimě', 'https://dvojka.rozhlas.cz/jak-ziji-divoka-zvirata-v-zime-7516898'], CSO = ['Česká společnost ornitologická: Čáp bílý', 'https://www.birdlife.cz/capi/capi-rodina/cap-bily/'];
  const OBDOBI = [['jaro', 'jaro'], ['leto', 'léto'], ['podzim', 'podzim'], ['zima', 'zima']];
  const SEZONA = {
    jezek: { zima: [0.15, 'v zimě spí, stopy ve sněhu jsou výjimka', null] },
    krecek: { zima: [0.15, 'od října do března spí v noře', ROZ] },
    jezevec: { zima: [0.7, 'větší část zimy prospí, vychází jen při oteplení', ROZ] },
    cap: { podzim: [0.2, 'koncem srpna odlétá do Afriky', CSO], zima: [0.15, 'zimuje v Africe, u nás zůstane jen výjimečně', CSO] },
  };
  /** Období podle data (kalendářní čtvrtletí po měsících: 3–5, 6–8, 9–11, 12–2). */
  const obdobiZ = d => ['zima', 'zima', 'jaro', 'jaro', 'jaro', 'leto', 'leto', 'leto', 'podzim', 'podzim', 'podzim', 'zima'][new Date(d).getMonth()] || null;
  const API = { RADY, MLADATA_U, SEZONA, OBDOBI, obdobiZ, ZDROJE_SEZONY: [ROZ, CSO] };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.STOPY_RADY = API;
})();
