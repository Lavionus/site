/* Hadí komando – seznam map (detailní malovaná válečná sada). Obrázky terénu a pozadí vyrobil Codex
   (zdroje a zpracování v _test/krecci_zdroje/, skript zpracuj.py). `utonuti` = sarkastické pointy. */
(function (global) {
  'use strict';
  const MAPY = [
    { id: 'zakopy', castice: 'dest', nazev: 'Zákopy', popis: 'Bahno, ostnatý drát a krátery', kapalina: 'bahno', vKapaline: 'v bahně',
      utonuti: ['Bahenní zábal. Poslední.', 'Zapadl jako bota.', 'Bláto si ho nechá.'],
      voda: ['rgba(70,52,32,.94)', 'rgba(128,102,64,.9)'], nebe: '#3a3e42' },
    { id: 'mesto', castice: 'jiskra', nazev: 'Rozbité město', popis: 'Trosky domů, rozbitý most a vrak auta', kapalina: 'řeka', vKapaline: 'v řece',
      utonuti: ['Ryby dostanou bílkoviny.', 'Plaval jako cihla.', 'Městská kanalizace děkuje.'],
      voda: ['rgba(26,40,54,.93)', 'rgba(90,112,134,.88)'], nebe: '#1d181c' },
    { id: 'hrbitov', castice: 'popel', nazev: 'Hřbitov', popis: 'Rakve, kosti a krypta pod kopcem', kapalina: 'bažina', vKapaline: 'v bažině',
      utonuti: ['Rovnou do hrobu. Praktické.', 'Bažina si bere svoje.', 'Pohřeb ušetřen.'],
      voda: ['rgba(30,48,30,.94)', 'rgba(84,112,70,.88)'], nebe: '#1a2030' },
    { id: 'tovarna', castice: 'popel', nazev: 'Továrna', popis: 'Rez, roury a ocelové nosníky', kapalina: 'kyselina', vKapaline: 'v kyselině',
      utonuti: ['Rozpuštěn na polévku.', 'Pracovní úraz.', 'Zbyla jen čelenka.'],
      voda: ['rgba(64,156,34,.9)', 'rgba(176,255,88,.92)'], nebe: '#4e3828', zhava: '#bfff5a' },
    { id: 'dzungle', castice: 'kapka', nazev: 'Džungle', popis: 'Ruiny chrámu, kořeny a vrak vrtulníku', kapalina: 'řeka s piraňami', vKapaline: 'u piraní',
      utonuti: ['Piraně mají hostinu.', 'Krokodýl děkuje.', 'Džungle nikomu nic nevrací.'],
      voda: ['rgba(34,70,52,.92)', 'rgba(96,150,110,.86)'], nebe: '#2a3a2a' },
    { id: 'vyhen', castice: 'jiskra', nazev: 'Výheň', popis: 'Čedič, láva a ohořelé kosti', kapalina: 'láva', vKapaline: 'v lávě',
      utonuti: ['Hadí steak, propečený.', 'Propečený do křupava.', 'Zbyl jen zápach a čelenka.'],
      voda: ['rgba(222,62,10,.94)', 'rgba(255,192,52,.95)'], nebe: '#3e0e0a', zhava: '#ffdd55' },
    { id: 'nahodna', castice: 'popel', nazev: 'Náhodné bojiště', popis: 'Pokaždé jiná krajina', kapalina: 'bahno', vKapaline: 'v bahně',
      utonuti: ['Bláto si ho nechá.', 'Žádný záchranář.'],
      voda: ['rgba(70,52,32,.94)', 'rgba(128,102,64,.9)'], nebe: '#3a3e42', nahodna: true },
    { id: 'stridat', nazev: 'Střídat mapy', popis: 'Každé kolo turnaje jiné bojiště', stridat: true },
  ];
  global.KRECCI_MAPY = MAPY;
})(typeof window !== 'undefined' ? window : globalThis);
