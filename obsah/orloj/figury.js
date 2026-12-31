/* orloj/figury.js – apoštolové, kohout a čtyři postavy po stranách číselníku jako SVG (ORLOJ_FIGURY).
   Pořadí apoštolů v okénkách podle současného stavu orloje (Wikipedie: Staroměstský orloj). */
(function () {
'use strict';
const T = 'stroke="#2a1a0c" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"', KUZE = '#d9a77f', ZL = '#e8bd55', DR = '#7a4c25', OC = '#cfd6dc';
const cesta = (d, f = 'none', d2 = '') => `<path d="${d}" fill="${f}" ${T} ${d2}/>`;
const tyc = (x1, y1, x2, y2, b = DR, s = 4) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#2a1a0c" stroke-width="${s + 2.4}" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${b}" stroke-width="${s}" stroke-linecap="round"/>`;
const ruka = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="5.5" fill="${KUZE}" ${T}/>`;
/* atribut v ruce; ruka je na (88, 100) */
const ATRIBUTY = {
  klic: () => tyc(88, 112, 88, 62, ZL, 4) + `<circle cx="88" cy="118" r="7" fill="none" stroke="#2a1a0c" stroke-width="6"/><circle cx="88" cy="118" r="7" fill="none" stroke="${ZL}" stroke-width="3.4"/>` + cesta('M88 60h13v5h-5v4h5v5H88z', ZL),
  sekera: () => tyc(88, 150, 88, 52) + cesta('M86 54C96 46 106 50 110 44C113 58 112 68 108 78C102 70 96 72 86 70Z', OC),
  krizek: () => tyc(88, 152, 88, 42) + tyc(76, 58, 100, 58),
  krizx: () => tyc(70, 142, 108, 52) + tyc(108, 142, 70, 52),
  mec: () => cesta('M85 94L86 44L88 38L90 44L91 94Z', OC) + tyc(79, 94, 97, 94, ZL, 3.4) + tyc(88, 96, 88, 108, DR, 3.4) + cesta('M20 92l22 4v28l-22-4z', '#8a2b22') + cesta('M24 97l14 2.5M24 103l14 2.5', 'none', 'opacity=".6"') + ruka(41, 112),
  pila: () => cesta('M84 146L84 52L98 56L98 146l-3-4l-3 4l-3-4l-3 4z', OC) + [0, 1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M98 ${60 + i * 10}l5 5l-5 5z" fill="${OC}" ${T}/>`).join('') + tyc(80, 50, 102, 54),
  kuze: () => cesta('M76 96C84 88 98 90 102 98L108 146C102 138 100 152 95 142C92 152 86 140 82 148C80 130 74 118 76 96Z', '#c98f66') + cesta('M84 112l4 6M94 108l3 9M88 126l5 5') + tyc(92, 74, 92, 92, DR, 3.4) + cesta('M89 74L90 50L95 58L95 74Z', OC),
  hul: () => tyc(88, 152, 88, 50) + `<path d="M88 50C84 34 106 34 101 50" fill="none" stroke="#2a1a0c" stroke-width="7" stroke-linecap="round"/><path d="M88 50C84 34 106 34 101 50" fill="none" stroke="${DR}" stroke-width="4" stroke-linecap="round"/>`,
  kyj: () => cesta('M85 142L80 62C79 46 98 46 97 62L91 142Z', DR) + cesta('M84 62l4 3M92 74l-4 3M85 86l4 2M91 58l-3-3'),
  kopi: () => tyc(88, 152, 88, 48, DR, 3.4) + cesta('M88 22L95 42L88 52L81 42Z', OC),
  kalich: () => cesta('M76 66H100C100 84 94 88 90 90V102H98V107H78V102H86V90C82 88 76 84 76 66Z', ZL) + cesta('M88 62C84 56 92 52 88 44', 'none') + `<ellipse cx="88" cy="66" rx="12" ry="3" fill="#7c1a1a" ${T}/>`,
  svitek: () => cesta('M74 80H102V124H74Z', '#f3e6c4') + cesta('M79 90h18M79 97h18M79 104h13M79 111h16', 'none', 'opacity=".55"') + `<rect x="70" y="74" width="36" height="8" rx="4" fill="#e0cb98" ${T}/><rect x="70" y="121" width="36" height="8" rx="4" fill="#e0cb98" ${T}/>`,
};
/* jméno, předmět, oděv, plášť, vlasy, délka vousu (0–3), pleš */
const APOSTOLE = [
  { okno: 0, jmeno: 'Jakub Mladší', predmet: 'valchářská hůl', a: 'hul', o: '#5a7a4a', p: '#a23b2a', v: '#5b3a22', b: 2 },
  { okno: 1, jmeno: 'Petr', predmet: 'klíč', a: 'klic', o: '#2f5b8f', p: '#d8a53a', v: '#d9d5cc', b: 2, ples: 1 },
  { okno: 0, jmeno: 'Ondřej', predmet: 'kříž ve tvaru X', a: 'krizx', o: '#7a3f6a', p: '#3f7a6a', v: '#cfcac0', b: 3 },
  { okno: 1, jmeno: 'Matěj', predmet: 'sekera', a: 'sekera', o: '#8f3a2a', p: '#4a5a8a', v: '#6b4526', b: 2 },
  { okno: 0, jmeno: 'Juda Tadeáš', predmet: 'kyj', a: 'kyj', o: '#3a6a7a', p: '#b5702a', v: '#7a4a24', b: 1 },
  { okno: 1, jmeno: 'Filip', predmet: 'kříž', a: 'krizek', o: '#9a7a2a', p: '#2f5a4a', v: '#3a261a', b: 1 },
  { okno: 0, jmeno: 'Tomáš', predmet: 'kopí', a: 'kopi', o: '#a24a3a', p: '#3a4a7a', v: '#4a2f1c', b: 1 },
  { okno: 1, jmeno: 'Pavel', predmet: 'meč a kniha', a: 'mec', o: '#2f6a4a', p: '#a22f2f', v: '#4a3222', b: 3, ples: 1 },
  { okno: 0, jmeno: 'Jan Evangelista', predmet: 'kalich', a: 'kalich', o: '#3f7a4a', p: '#b5322f', v: '#b5803a', b: 0 },
  { okno: 1, jmeno: 'Šimon Kananejský', predmet: 'pila', a: 'pila', o: '#6a4a8a', p: '#c78f3a', v: '#c9c4ba', b: 2, ples: 1 },
  { okno: 0, jmeno: 'Barnabáš', predmet: 'svitek', a: 'svitek', o: '#2f4f8a', p: '#8a6a3a', v: '#5a3a24', b: 3 },
  { okno: 1, jmeno: 'Bartoloměj', predmet: 'stažená kůže', a: 'kuze', o: '#c0b49a', p: '#7a2f3a', v: '#2f2018', b: 2 },
];
function tvar(cx, cy, vlasy, vous, ples) {
  return (vous === 0 || !ples ? cesta(`M${cx - 15} ${cy + 16}C${cx - 22} ${cy - 24} ${cx + 22} ${cy - 24} ${cx + 15} ${cy + 16}Z`, vlasy) : cesta(`M${cx - 14} ${cy + 8}C${cx - 19} ${cy - 6} ${cx - 14} ${cy - 10} ${cx - 10} ${cy - 10}H${cx + 10}C${cx + 14} ${cy - 10} ${cx + 19} ${cy - 6} ${cx + 14} ${cy + 8}Z`, vlasy))
    + `<ellipse cx="${cx}" cy="${cy}" rx="11.5" ry="15" fill="${KUZE}" ${T}/>`
    + (!ples ? cesta(`M${cx - 12} ${cy - 3}C${cx - 10} ${cy - 20} ${cx + 10} ${cy - 20} ${cx + 12} ${cy - 3}C${cx + 6} ${cy - 11} ${cx - 5} ${cy - 11} ${cx - 12} ${cy - 3}Z`, vlasy) : cesta(`M${cx - 3} ${cy - 13}q3 -3 6 0`, vlasy))
    + (vous ? cesta(`M${cx - 11} ${cy + 2}C${cx - 9} ${cy + 8} ${cx - 5} ${cy + 5} ${cx} ${cy + 6}C${cx + 5} ${cy + 5} ${cx + 9} ${cy + 8} ${cx + 11} ${cy + 2}C${cx + 12} ${cy + 12 + vous * 3} ${cx + 4} ${cy + 15 + vous * 5} ${cx} ${cy + 16 + vous * 5}C${cx - 4} ${cy + 15 + vous * 5} ${cx - 12} ${cy + 12 + vous * 3} ${cx - 11} ${cy + 2}Z`, vlasy) : '')
    + `<path d="M${cx - 7} ${cy - 4}q3 -2.5 5 0M${cx + 2} ${cy - 4}q3 -2.5 5 0M${cx} ${cy - 2}l-2 5h3M${cx - 3} ${cy + 9}q3 1.5 6 0" fill="none" stroke="#2a1a0c" stroke-width="1.3" stroke-linecap="round"/><circle cx="${cx - 4.5}" cy="${cy - 1.5}" r="1.3" fill="#2a1a0c"/><circle cx="${cx + 4.5}" cy="${cy - 1.5}" r="1.3" fill="#2a1a0c"/>`;
}
const obal = (telo, trida = '') => `<svg viewBox="0 0 120 160" class="figura ${trida}" aria-hidden="true">${telo}</svg>`;
const roucho = (o, p) => cesta('M52 52H68V80H52Z', KUZE) + cesta('M24 162C22 104 34 78 48 70Q60 66 72 70C86 78 98 104 96 162Z', o) + cesta('M52 82L48 162M66 84L70 162', 'none', 'opacity=".45"') + cesta('M46 70C32 78 22 104 22 162H52C54 128 64 100 78 74Q74 69 70 70C62 78 54 78 46 70Z', p) + cesta('M36 96C34 116 34 136 34 160M44 100C44 118 43 140 43 160', 'none', 'opacity=".4"');
function apostol(x) {
  return obal(`<circle cx="60" cy="42" r="26" fill="${ZL}" ${T}/><circle cx="60" cy="42" r="21" fill="none" stroke="#a8741d" stroke-width="1.5"/>` + roucho(x.o, x.p) + tvar(60, 44, x.v, x.b, x.ples) + ATRIBUTY[x.a]() + cesta('M70 78C86 84 92 92 90 104L82 108C80 98 74 94 66 94Z', x.o) + ruka(87, 103));
}
/* postavy po stranách číselníku; .hlava a .paze se při představení hýbou */
const POSTAVY = {
  marnivec: () => obal(roucho('#7a2f5a', '#2f6a8a') + `<g class="hlava">${tvar(60, 44, '#8a5a24', 0)}${cesta('M42 34C44 12 80 14 80 30C70 26 52 28 42 34Z', '#a22f2f')}${cesta('M76 24C90 10 98 20 92 30C88 24 82 24 76 24Z', '#f3e6c4')}</g><g class="paze">${tyc(92, 116, 92, 92, ZL, 4)}<ellipse cx="92" cy="74" rx="14" ry="18" fill="${ZL}" ${T}/><ellipse cx="92" cy="74" rx="10" ry="14" fill="#bfe0ea" ${T}/><path d="M86 80l10-14" stroke="#fff" stroke-width="3"/>${ruka(92, 106)}</g>`),
  lakomec: () => obal(roucho('#4a5a3a', '#8a7a3a') + `<g class="hlava">${tvar(60, 44, '#a89a86', 3)}${cesta('M42 32C46 14 74 14 78 32Z', '#5a4a2a')}${cesta('M38 33H82', 'none', 'style="stroke-width:4"')}</g>${tyc(26, 156, 30, 60)}${ruka(29, 100)}<g class="paze">${cesta('M78 98C70 120 76 134 91 134C106 134 112 120 104 98Z', '#b5803a')}${cesta('M78 98C84 90 98 90 104 98C96 102 86 102 78 98Z', '#8a5a24')}<circle cx="91" cy="117" r="7" fill="${ZL}" ${T}/>${ruka(91, 93)}</g>`),
  smrt: () => obal(`${tyc(104, 0, 104, 74, '#8a7a5a', 2)}` + cesta('M60 60V134', 'none', 'style="stroke:#e9dfc6;stroke-width:8"') + [84, 94, 104, 114].map((y, i) => cesta(`M60 ${y}C44 ${y - 5} ${36 + i * 2} ${y + 2} ${40 + i * 2} ${y + 8}M60 ${y}C76 ${y - 5} ${84 - i * 2} ${y + 2} ${80 - i * 2} ${y + 8}`, 'none', 'style="stroke:#e9dfc6;stroke-width:4.5"')).join('') + cesta('M44 134C52 126 68 126 76 134C72 146 48 146 44 134Z', '#e9dfc6') + cesta('M52 144V162M68 144V162', 'none', 'style="stroke:#e9dfc6;stroke-width:6"')
    + `<g class="hlava">${cesta('M42 40C40 14 80 14 78 40C78 50 72 52 71 56V64H49V56C48 52 42 50 42 40Z', '#f1e8d2')}<ellipse cx="51.5" cy="40" rx="5.5" ry="6.5" fill="#1a0f08"/><ellipse cx="68.5" cy="40" rx="5.5" ry="6.5" fill="#1a0f08"/>${cesta('M60 46l-3 7h6z', '#1a0f08')}${cesta('M54 57v7M60 57v7M66 57v7')}</g><path d="M42 82L28 104L38 118" fill="none" stroke="#e9dfc6" stroke-width="5" stroke-linejoin="round"/><g>${cesta('M28 112H52M28 146H52', 'none', 'style="stroke-width:4"')}${cesta('M31 113C31 126 39 126 39 129C39 132 31 132 31 145H49C49 132 41 132 41 129C41 126 49 126 49 113Z', 'rgba(210,232,240,.85)')}${cesta('M33 145C36 138 44 138 47 145Z', '#d9a83a')}</g><g class="paze zvoni"><path d="M78 82L96 96L104 70" fill="none" stroke="#e9dfc6" stroke-width="5" stroke-linejoin="round"/><circle cx="104" cy="70" r="5" fill="#f1e8d2" ${T}/></g>`),
  turek: () => obal(roucho('#a22f2f', '#2f4a8a') + `<g class="hlava">${tvar(60, 46, '#2a1a12', 1)}${cesta('M40 36C36 14 84 14 80 36C70 28 50 28 40 36Z', '#f1ead8')}${cesta('M42 32C54 22 66 22 78 32M46 24C56 18 66 18 74 24')}<circle cx="60" cy="26" r="4" fill="#b5322f" ${T}/>${cesta('M60 20C56 8 66 4 66 0C72 8 68 16 60 20Z', ZL)}</g>${cesta('M44 150C40 118 78 96 96 112C112 126 96 156 72 154Z', '#b5702a')}<circle cx="76" cy="132" r="7" fill="#2a1a0c"/>${tyc(62, 118, 26, 84, DR, 5)}${cesta('M88 140L28 86M84 146L24 90', 'none', 'style="stroke:#f3e6c4;stroke-width:1"')}<g class="paze">${ruka(88, 122)}</g>${ruka(40, 98)}`),
};
const kohout = () => `<svg viewBox="0 0 120 120" class="figura kohout" aria-hidden="true"><defs><linearGradient id="okGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset=".45" stop-color="#e3b34a"/><stop offset="1" stop-color="#8d5c14"/></linearGradient></defs>${cesta('M34 74C8 72 2 46 14 26C16 44 22 48 28 50C20 36 26 20 36 16C34 34 40 46 48 56Z', 'url(#okGold)')}${cesta('M30 70C34 96 74 102 86 74C92 60 88 46 84 38L66 40C64 56 46 58 30 70Z', 'url(#okGold)')}${cesta('M42 74C52 88 70 84 74 66C62 72 52 72 42 74Z', '#c99434')}${cesta('M56 97V110M66 96V110M50 111H62M61 111H74', 'none', 'style="stroke:#8d5c14;stroke-width:4"')}<g class="hlava">${cesta('M66 42C62 24 72 16 82 20C92 24 90 36 86 44Z', 'url(#okGold)')}${cesta('M70 20C66 12 72 8 75 13C75 4 83 4 83 12C87 6 94 10 89 20C84 18 76 17 70 20Z', '#b5322f')}${cesta('M89 25L102 24L89 31Z', '#d9862a')}${cesta('M89 31L99 34L88 35Z', '#d9862a', 'class="zobak"')}${cesta('M88 35C94 40 90 47 86 44Z', '#b5322f')}<circle cx="82" cy="26" r="2.4" fill="#1a0f08"/></g></svg>`;
window.ORLOJ_FIGURY = { APOSTOLE, apostol, POSTAVY, kohout };
})();
