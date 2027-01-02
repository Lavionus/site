/* historicalWeather/info.js – text okna „O datech a výpočtech“.
   Čísla ve srovnání modelu s měřením jsou z 2. 1. 2027 (denní data ČHMÚ × Open-Meteo models=era5, body stanic, roky 1991–2020). */
window.POCASI_INFO = (stazeno, stanic) => `
<h4>Odkud data jsou</h4>
<ul>
  <li><b>Měření.</b> Pro Česko ${stanic} stanic ČHMÚ s dlouhou řadou. Praha, Klementinum měří teplotu od roku 1775. Data jsou uložená na tomto webu ve stavu z ${stazeno}, takže fungují rychle a bez limitů. Měsíční hodnoty spočítané stránkou byly u tří stanic porovnány s oficiálními měsíčními hodnotami ČHMÚ a shodují se; výjimkou jsou jen ojedinělé měsíce slunečního svitu s chybějícím dnem.</li>
  <li><b>Model.</b> Pro ostatní místa světa reanalýza ERA5: výpočet počasí zpětně sladěný s měřeními, čtverce asi 25 km. Má zpoždění asi 5 dní. Řada se stáhne jednou a zůstane uložená v prohlížeči. V pohledu „Moje data“ ji uložíte do souboru JSON, načtete zpátky a uvidíte, které dny chybí.</li>
  <li><b>Hodinový průběh dne</b> je vždy z modelu (Open-Meteo), i u stanic.</li>
</ul>
<h4>Jak moc se model liší od měření</h4>
<div class="tab-obal"><table class="tab"><thead><tr><th>Průměr 1991–2020</th><th>Praha, Ruzyně měření</th><th>model</th><th>Brno, Tuřany měření</th><th>model</th><th>Lysá hora měření</th><th>model</th></tr></thead><tbody>
<tr><td>Teplota °C</td><td>9,0</td><td>9,3</td><td>10,0</td><td>10,2</td><td>3,7</td><td>3,0</td></tr>
<tr><td>Srážky mm</td><td>495</td><td>629</td><td>511</td><td>643</td><td>1 459</td><td>976</td></tr>
<tr><td>Letní dny</td><td>46</td><td>41</td><td>62</td><td>54</td><td>5</td><td>3</td></tr>
<tr><td>Mrazové dny</td><td>97</td><td>87</td><td>94</td><td>78</td><td>162</td><td>190</td></tr>
</tbody></table></div>
<ul>
  <li>Sluneční svit stránka u modelu neukazuje. V Praze ho model má o 59 % víc, než stanice naměřila.</li>
  <li>Používá se jen jeden model pro celou řadu. Běžné nastavení Open-Meteo v čase střídá několik modelů s různým rozlišením a na jejich rozhraní vzniká falešný skok v teplotě i v počtu horkých dnů.</li>
</ul>
<h4>Co se jak počítá</h4>
<ul>
  <li><b>Normál</b> je průměr za třicet let. Platí, jen když má úplná data aspoň 80 % let.</li>
  <li><b>Úplnost.</b> Průměr měsíce neplatí, když chybí 11 a víc dní nebo 5 dní po sobě. Úhrn srážek neplatí, když chybí jediný den. U slunečního svitu a počtů dní se připouští jeden chybějící den. Rok platí, jen když platí všechny jeho měsíce. Neplatná hodnota je pomlčka.</li>
  <li><b>Průměrná denní teplota</b> je u stanic (T<sub>7</sub> + T<sub>14</sub> + 2 · T<sub>21</sub>) ÷ 4, u modelu průměr 24 hodin.</li>
  <li><b>Obvyklé hodnoty dne</b> jsou z daného dne a sedmi dnů před ním a po něm ve všech letech normálu, tedy asi ze 450 hodnot.</li>
  <li><b>Odhady z modelu.</b> Díry v měření jde v pohledu „Moje data“ doplnit z modelu ERA5. Teploty se posunou o průměrný rozdíl stanice a modelu ve stejném měsíci, srážky a nárazy větru se přepočtou poměrem. Chyba byla změřena tak, že se z řad tří stanic vymazala skutečná měření a porovnala s odhadem.</li>
  <li><b>Trend</b> je Senova směrnice (medián sklonů mezi všemi dvojicemi let), průkaznost ověřuje Mannův–Kendallův test. Když jsou si sousední roky podobné, výpočet to zohlední a je opatrnější (Hamed a Rao, 1998). Průkazný znamená p &lt; 0,05.</li>
  <li><b>Horká vlna</b> podle Kyselého: souvislé období, kde maximum dosáhlo 30 °C aspoň ve třech dnech, průměr maxim je aspoň 30 °C a žádné maximum nekleslo pod 25 °C.</li>
  <li><b>Vegetační období</b> začíná prvním úsekem šesti dnů s průměrem nad 5 °C a končí před prvním úsekem šesti dnů pod 5 °C ve druhé polovině roku (index GSL).</li>
  <li><b>Mráz</b> je minimum pod 0 °C ve dvou metrech nad zemí. Při zemi mrzne častěji, na jaře i o několik týdnů déle.</li>
  <li><b>SPI</b> porovnává srážky s rozdělením srážek ve stejných měsících normálu. Hodnota −1 nebo nižší nastává přibližně jednou za šest let.</li>
  <li><b>Podnebí podle Köppena</b> se dělí na C a D podle toho, jestli je nejchladnější měsíc nad 0 °C. V Česku je řada míst těsně na hranici.</li>
</ul>
<h4>Kde mají dlouhé řady meze</h4>
<ul>
  <li><b>Data nejsou homogenizovaná.</b> Stěhování stanice, výměna přístrojů nebo růst města můžou vytvořit změnu, která není změnou podnebí. Známá stěhování stránka vypíše u trendů.</li>
  <li><b>Praha, Klementinum</b> leží v centru města, které je teplejší než okolí a časem se ohřívalo i tím, jak rostlo.</li>
  <li><b>Vítr a sluneční svit</b> se dřív měřily jinými přístroji, srovnávejte je hlavně za poslední desetiletí.</li>
  <li><b>Letošní a loňské hodnoty</b> jsou provozní a ČHMÚ je může ještě opravit.</li>
  <li>Stránka není oficiální služba ČHMÚ. Pro úřední účely (pojišťovna, soud) si vyžádejte posudek ČHMÚ.</li>
</ul>`;
