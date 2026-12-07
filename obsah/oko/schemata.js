/* Oko – kreslená schémata (SVG) částí, které nejsou ve 3D modelu:
 *   zepredu – oko zepředu, víčka a slzné ústrojí
 *   sitnice – vrstvy sítnice pod mikroskopem, tyčinky a čípky
 *   draha   – zraková dráha z očí do zrakové kůry a výpadky zorného pole
 * Části s atributem data-cast jsou klikací (otevřou popis v panelu).
 */
(function (root) {
'use strict';
const POM = root.OKO_POM, h = POM.h, T = POM.T;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const t = s => esc(T(s));

const NAZVY = { zepredu: 'Oko zepředu, víčka a slzy', sitnice: 'Sítnice pod mikroskopem', draha: 'Zraková dráha do mozku' };

/* Popisek s vodicí čarou: text u bodu [tx, ty], čára k [x, y]. */
function popis(text, tx, ty, x, y, kotva, cast) {
  // vodicí čára vychází z toho konce textu, který je cíli blíž (šířka textu se odhaduje z počtu znaků)
  const sir = T(text).length * 8.4, l = kotva === 'end' ? tx - sir : kotva === 'middle' ? tx - sir / 2 : tx, p = l + sir;
  let zx, zy = ty - 5;
  if (x > p + 6) zx = p + 5; else if (x < l - 6) zx = l - 5; else { zx = Math.max(l + 6, Math.min(p - 6, x)); zy = y > ty ? ty + 5 : ty - 17; }
  return `<g class="sch-popis"${cast ? ` data-cast="${cast}" tabindex="0" role="button"` : ''}><line x1="${zx}" y1="${zy}" x2="${x}" y2="${y}"/><circle cx="${x}" cy="${y}" r="2.6"/>` +
    `<text x="${tx}" y="${ty}" text-anchor="${kotva || 'start'}">${t(text)}</text></g>`;
}

function zepredu() {
  let s = '';
  const otvor = 'M190 282 Q300 186 410 190 Q545 196 612 286 Q520 354 400 354 Q280 352 190 282 Z';
  // obličej, obočí, nos
  s += `<rect x="70" y="60" width="700" height="430" rx="60" fill="#eac6a8"/>`;
  s += `<path d="M700 90 Q742 290 716 470" fill="none" stroke="#c99a7c" stroke-width="5" stroke-linecap="round"/><path d="M716 470 Q690 492 664 470" fill="none" stroke="#c99a7c" stroke-width="4" stroke-linecap="round"/>`;
  s += `<path d="M168 150 Q330 78 520 112 Q590 126 628 156" fill="none" stroke="#5a3a22" stroke-width="20" stroke-linecap="round"/>`;
  // víčka
  s += `<g data-cast="vicka" tabindex="0" role="button" aria-label="${t('Víčka')}"><path d="M160 290 Q290 150 410 152 Q560 156 640 290 Q545 196 410 190 Q300 186 190 282 Z" fill="#dfb394"/>` +
    `<path d="M172 292 Q280 396 400 398 Q530 396 628 296 Q520 354 400 354 Q280 352 190 282 Z" fill="#e3ba9c"/>` +
    `<path d="M168 262 Q300 132 412 134 Q565 138 642 262" fill="none" stroke="#c49474" stroke-width="3"/></g>`;
  // slzná žláza a její vývody
  s += `<g data-cast="slzna_zlaza" tabindex="0" role="button" aria-label="${t('Slzná žláza')}"><g transform="rotate(-24 232 168)"><ellipse cx="232" cy="168" rx="74" ry="32" fill="#f2a56f" stroke="#c9713c" stroke-width="2"/>` +
    [0, 1, 2, 3, 4, 5, 6].map(i => `<circle cx="${180 + i * 17}" cy="${166 + (i % 2) * 9 - 4}" r="11" fill="#f7bb8c" stroke="#d98a55" stroke-width="1"/>`).join('') + `</g>` +
    [0, 1, 2, 3].map(i => `<path d="M${214 + i * 22} ${190 - i * 7} q4 16 ${6 + i} ${30 - i * 3}" fill="none" stroke="#c9713c" stroke-width="2.5"/>`).join('') + `</g>`;
  // bělmo, duhovka, zornice (oříznuté oční štěrbinou)
  s += `<clipPath id="schOtvor"><path d="${otvor}"/></clipPath><g clip-path="url(#schOtvor)">` +
    `<g data-cast="spojivka" tabindex="0" role="button" aria-label="${t('Spojivka')}"><path d="${otvor}" fill="#f6f1e8"/>` +
    [[232, 290, 60, -8], [250, 262, 44, 10], [560, 300, -52, -6], [548, 272, -38, 12], [300, 330, 40, -14]].map(v => `<path d="M${v[0]} ${v[1]} q${v[2] / 2} ${v[3]} ${v[2]} ${v[3] / 2}" fill="none" stroke="#d98a80" stroke-width="1.3"/>`).join('') +
    `<ellipse cx="588" cy="286" rx="17" ry="13" fill="#eea39a"/></g>` +
    `<g data-cast="duhovka" tabindex="0" role="button" aria-label="${t('Duhovka')}"><circle cx="402" cy="268" r="80" fill="#6b4424" stroke="#2c1a0e" stroke-width="5"/>` +
    Array.from({ length: 48 }, (_, i) => { const u = i / 48 * 6.283; return `<line x1="${402 + Math.cos(u) * 34}" y1="${268 + Math.sin(u) * 34}" x2="${402 + Math.cos(u) * 74}" y2="${268 + Math.sin(u) * 74}" stroke="${i % 3 ? '#9a6a30' : '#3c200d'}" stroke-width="2" opacity=".65"/>`; }).join('') + `</g>` +
    `<g data-cast="zornice" tabindex="0" role="button" aria-label="${t('Zornice')}"><circle cx="402" cy="268" r="31" fill="#0b0b0d"/></g>` +
    `<ellipse cx="376" cy="240" rx="16" ry="10" fill="#fff" opacity=".8" pointer-events="none"/></g>`;
  s += `<path d="${otvor}" fill="none" stroke="#a9765a" stroke-width="3"/>`;
  // Meibomovy žlázy ve víčkách (jako by víčko bylo průsvitné)
  let zl = '';
  for (let i = 0; i < 24; i++) { const u = 0.07 + 0.86 * i / 23, x = 190 + 422 * u, y = 282 - 96 * Math.sin(Math.PI * u) + (u > 0.5 ? 4 * (u - 0.5) : 0), n = (u - 0.5) * 0.7; zl += `<line x1="${x}" y1="${y - 5}" x2="${x + n * 30}" y2="${y - 40}"/>`; }
  for (let i = 0; i < 19; i++) { const u = 0.1 + 0.8 * i / 18, x = 190 + 422 * u, y = 284 + 70 * Math.sin(Math.PI * u), n = (u - 0.5) * 0.5; zl += `<line x1="${x}" y1="${y + 5}" x2="${x + n * 20}" y2="${y + 30}"/>`; }
  s += `<g data-cast="meibom" tabindex="0" role="button" aria-label="${t('Meibomovy žlázy')}" stroke="#f6e27a" stroke-width="5" stroke-linecap="round" opacity=".9">${zl}</g>`;
  // řasy
  let ra = '';
  for (let i = 0; i < 34; i++) { const u = 0.05 + 0.9 * i / 33, x = 190 + 422 * u, y = 282 - 96 * Math.sin(Math.PI * u), n = (u - 0.5) * 2; ra += `<path d="M${x} ${y} q${n * 9} ${-12} ${n * 18 - 2} ${-24 - 8 * Math.sin(Math.PI * u)}"/>`; }
  for (let i = 0; i < 22; i++) { const u = 0.12 + 0.76 * i / 21, x = 190 + 422 * u, y = 284 + 70 * Math.sin(Math.PI * u), n = (u - 0.5) * 2; ra += `<path d="M${x} ${y} q${n * 5} 6 ${n * 9} ${12 + 3 * Math.sin(Math.PI * u)}"/>`; }
  s += `<g data-cast="rasy" tabindex="0" role="button" aria-label="${t('Řasy')}" fill="none" stroke="#2a1a10" stroke-width="2.2" stroke-linecap="round">${ra}</g>`;
  // tok slz přes oko
  s += `<g data-cast="slzny_film" tabindex="0" role="button" aria-label="${t('Slzný film')}" fill="none" stroke="#3d9be0" stroke-width="3.5" stroke-linecap="round" marker-end="url(#schSipka)">` +
    `<path d="M262 226 Q330 250 372 232" stroke-dasharray="2 9"/><path d="M290 300 Q410 340 540 306" stroke-dasharray="2 9"/><path d="M440 222 Q520 232 566 268" stroke-dasharray="2 9"/></g>`;
  // slzné cesty: body, kanálky, vak, slzovod
  s += `<g data-cast="slzne_cesty" tabindex="0" role="button" aria-label="${t('Slzné cesty')}"><path d="M590 268 Q622 258 650 276 M588 302 Q622 308 650 284" fill="none" stroke="#3d9be0" stroke-width="6" stroke-linecap="round"/>` +
    `<ellipse cx="664" cy="268" rx="15" ry="32" fill="#7fbdf0" stroke="#3d9be0" stroke-width="3"/><path d="M664 298 Q676 380 668 452" fill="none" stroke="#3d9be0" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M664 298 Q676 380 668 452" fill="none" stroke="#7fbdf0" stroke-width="5" stroke-linecap="round"/><circle cx="590" cy="268" r="4.5" fill="#12406e"/><circle cx="588" cy="302" r="4.5" fill="#12406e"/>` +
    `<path d="M668 462 q-7 12 0 18 q7 -6 0 -18" fill="#3d9be0"/></g>`;
  s += popis('Slzná žláza', 96, 96, 190, 150, 'start', 'slzna_zlaza') + popis('Meibomovy žlázy', 430, 84, 440, 158, 'start', 'meibom') + popis('Řasy', 96, 290, 214, 258, 'start', 'rasy') +
    popis('Horní víčko', 96, 246, 232, 228, 'start', 'vicka') + popis('Duhovka', 96, 330, 340, 300, 'start', 'duhovka') + popis('Zornice', 96, 360, 398, 276, 'start', 'zornice') +
    popis('Bělmo se spojivkou', 96, 420, 268, 300, 'start', 'spojivka') + popis('Dolní víčko', 300, 452, 380, 384, 'start', 'vicka') + popis('Slzy stékají k nosu', 440, 420, 470, 322, 'start', 'slzny_film') +
    popis('Slzné body', 640, 186, 591, 264, 'end', 'slzne_cesty') + popis('Slzný vak', 752, 232, 672, 256, 'end', 'slzne_cesty') + popis('Slzovod do nosu', 752, 400, 676, 392, 'end', 'slzne_cesty');
  s += `<text class="sch-pozn" x="420" y="512" text-anchor="middle">${t('Pravé oko při pohledu zepředu – nos je vpravo')}</text>`;
  return { viewBox: '0 0 840 524', svg: s };
}

function sitnice() {
  let s = '';
  const Y0 = 70, VY = 300;
  // vrstvy zleva (odkud přichází světlo) doprava
  s += `<rect x="40" y="${Y0}" width="90" height="${VY}" fill="#dcebf7"/><g data-cast="nerv" tabindex="0" role="button" aria-label="${t('Zrakový nerv')}"><rect x="130" y="${Y0}" width="46" height="${VY}" fill="#f7eec0"/>` +
    [0, 1, 2, 3, 4].map(i => `<path d="M${138 + i * 8} ${Y0} V${Y0 + VY}" stroke="#d9b84a" stroke-width="3" fill="none"/>`).join('') + `</g>`;
  s += `<g data-cast="sitnice" tabindex="0" role="button" aria-label="${t('Sítnice')}"><rect x="176" y="${Y0}" width="244" height="${VY}" fill="#fbe9d0"/>`;
  for (let i = 0; i < 6; i++) { const y = Y0 + 28 + i * 49;                          // gangliové buňky a jejich vlákna
    s += `<path d="M196 ${y} Q168 ${y} ${150 + (i % 3) * 8} ${y + 40} " fill="none" stroke="#d9b84a" stroke-width="3"/><circle cx="212" cy="${y}" r="17" fill="#8d7fd6" stroke="#5a4ca8" stroke-width="2"/><circle cx="212" cy="${y}" r="6" fill="#5a4ca8"/>`; }
  for (let i = 0; i < 9; i++) { const y = Y0 + 20 + i * 32.5;                         // bipolární buňky
    s += `<path d="M229 ${Y0 + 28 + Math.round(i * 5 / 8) * 49} L300 ${y} L388 ${y}" fill="none" stroke="#4c9a6a" stroke-width="2.2"/><ellipse cx="312" cy="${y}" rx="11" ry="9" fill="#6fc48e" stroke="#3d8358" stroke-width="2"/>`; }
  for (const y of [Y0 + 60, Y0 + 190]) s += `<path d="M262 ${y - 46} V${y + 46}" stroke="#e08a3c" stroke-width="2.4" fill="none"/><ellipse cx="262" cy="${y}" rx="8" ry="11" fill="#f3b062" stroke="#c9722a" stroke-width="2"/>`;   // amakrinní
  for (const y of [Y0 + 110, Y0 + 250]) s += `<path d="M366 ${y - 50} V${y + 44}" stroke="#e08a3c" stroke-width="2.4" fill="none"/><ellipse cx="366" cy="${y}" rx="8" ry="11" fill="#f3b062" stroke="#c9722a" stroke-width="2"/>`;   // horizontální
  s += `</g>`;
  // tyčinky a čípky
  s += `<g data-cast="tycinky_cipky" tabindex="0" role="button" aria-label="${t('Tyčinky a čípky')}"><rect x="420" y="${Y0}" width="150" height="${VY}" fill="#fff6e4"/>`;
  const barvyC = ['#e04a3a', '#3fae5a', '#e04a3a', '#3a78e0', '#3fae5a'];
  for (let i = 0; i < 14; i++) { const y = Y0 + 14 + i * 21;
    if (i % 3 === 1) { const b = barvyC[Math.floor(i / 3) % 5]; s += `<circle cx="432" cy="${y}" r="7.5" fill="${b}" opacity=".85"/><path d="M439 ${y - 8} L486 ${y - 9} L540 ${y - 2.5} L540 ${y + 2.5} L486 ${y + 9} L439 ${y + 8} Z" fill="${b}"/>`; }
    else s += `<circle cx="432" cy="${y}" r="6" fill="#8a8f9c"/><rect x="438" y="${y - 3.4}" width="50" height="6.8" fill="#a7abb6"/><rect x="488" y="${y - 4.6}" width="76" height="9.2" rx="3" fill="#7c8190"/>`; }
  s += `</g>`;
  // pigmentový epitel, cévnatka, bělima
  s += `<g data-cast="sitnice" tabindex="0" role="button" aria-label="${t('Sítnice')}">` + Array.from({ length: 8 }, (_, i) => `<rect x="572" y="${Y0 + 2 + i * 37.3}" width="40" height="34" rx="5" fill="#6b4a2a" stroke="#3c2814" stroke-width="2"/><circle cx="592" cy="${Y0 + 19 + i * 37.3}" r="7" fill="#3c2814"/>`).join('') + `</g>`;
  s += `<g data-cast="cevnatka" tabindex="0" role="button" aria-label="${t('Cévnatka')}"><rect x="614" y="${Y0}" width="86" height="${VY}" fill="#8c2f2c"/>` +
    [[640, 40, 16, 30], [676, 100, 18, 40], [642, 170, 17, 34], [674, 236, 16, 36], [644, 280, 14, 16]].map(v => `<ellipse cx="${v[0]}" cy="${Y0 + v[1]}" rx="${v[2]}" ry="${v[3]}" fill="#d8402f" stroke="#5c1414" stroke-width="2"/>`).join('') + `</g>`;
  s += `<rect x="700" y="${Y0}" width="70" height="${VY}" fill="#ece5d6"/>`;
  // šipky: světlo zleva doprava, signál zprava doleva
  s += `<g fill="none" stroke-linecap="round"><path d="M52 ${Y0 - 22} H548" stroke="#e8a920" stroke-width="5" marker-end="url(#schSipkaZ)"/><path d="M548 ${Y0 + VY + 20} H150 V${Y0 + VY + 44}" stroke="#3d9be0" stroke-width="5" marker-end="url(#schSipka)"/></g>`;
  s += `<text class="sch-text" x="60" y="${Y0 - 32}">${t('světlo')}</text><text class="sch-text" x="560" y="${Y0 + VY + 25}">${t('signál do mozku')}</text>`;
  const pod = (x, text, cast) => `<text class="sch-text sch-maly"${cast ? ` data-cast="${cast}" tabindex="0" role="button"` : ''} x="${x}" y="${Y0 + VY + 62}" text-anchor="middle">${t(text)}</text>`;
  s += `<text class="sch-text sch-maly" x="85" y="${Y0 + 20}" text-anchor="middle">${t('sklivec')}</text>` + pod(153, 'vlákna') + pod(212, 'gangliové', 'sitnice') + pod(312, 'bipolární', 'sitnice') + pod(495, 'tyčinky a čípky', 'tycinky_cipky') + pod(592, 'pigment', 'sitnice') + pod(657, 'cévnatka', 'cevnatka') + pod(735, 'bělima');
  s += `<text class="sch-text sch-maly" x="153" y="${Y0 + VY + 78}" text-anchor="middle">${t('nervu')}</text><text class="sch-text sch-maly" x="212" y="${Y0 + VY + 78}" text-anchor="middle">${t('buňky')}</text><text class="sch-text sch-maly" x="312" y="${Y0 + VY + 78}" text-anchor="middle">${t('buňky')}</text><text class="sch-text sch-maly" x="592" y="${Y0 + VY + 78}" text-anchor="middle">${t('epitel')}</text>`;

  // graf 1: hustota tyčinek a čípků napříč sítnicí
  const gx = 50, gy = 508, gw = 330, gh = 150;
  let g = `<g data-cast="tycinky_cipky" tabindex="0" role="button"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" class="sch-ram"/>`;
  const naX = st => gx + gw * (st + 70) / 140;
  let pr = '', pc = '';
  for (let st = -70; st <= 70; st += 1) {
    const a = Math.abs(st), rods = a < 1 ? 0 : 150 * Math.pow(Math.min(1, a / 18), 1.4) * Math.exp(-Math.pow(Math.max(0, a - 18) / 62, 1.5)), cones = 6 + 144 * Math.exp(-a / 1.6);
    const slepa = st > 12.5 && st < 18.5;
    pr += `${st === -70 || st === 19 ? 'M' : 'L'}${naX(st)} ${gy + gh - (slepa ? 0 : rods) * gh / 165} `;
    pc += `${st === -70 || st === 19 ? 'M' : 'L'}${naX(st)} ${gy + gh - (slepa ? 0 : cones) * gh / 165} `;
  }
  g += `<path d="${pr}" fill="none" stroke="#8a8f9c" stroke-width="3"/><path d="${pc}" fill="none" stroke="#e04a3a" stroke-width="3"/>` +
    `<rect x="${naX(12.5)}" y="${gy}" width="${naX(18.5) - naX(12.5)}" height="${gh}" fill="#888" opacity=".25"/>` +
    `<text class="sch-text sch-maly" x="${naX(0)}" y="${gy + gh + 16}" text-anchor="middle">${t('fovea')}</text><text class="sch-text sch-maly" x="${naX(15.5)}" y="${gy - 6}" text-anchor="middle">${t('slepá skvrna')}</text>` +
    `<text class="sch-text sch-maly" x="${gx + 4}" y="${gy + gh + 16}">${t('ke spánku')}</text><text class="sch-text sch-maly" x="${gx + gw - 4}" y="${gy + gh + 16}" text-anchor="end">${t('k nosu')}</text>` +
    `<text class="sch-text sch-maly" x="${naX(-46)}" y="${gy + 62}" text-anchor="middle" style="fill:#6a6f7c">${t('tyčinky')}</text><text class="sch-text sch-maly" x="${naX(3.5)}" y="${gy + 20}" style="fill:#c8372a">${t('čípky')}</text>` +
    `<text class="sch-text" x="${gx}" y="${gy - 22}">${t('Kde na sítnici jsou tyčinky a kde čípky')}</text></g>`;
  // graf 2: citlivost tří druhů čípků a tyčinek na barvy
  const hx = 440, hw = 330;
  let k = `<g data-cast="tycinky_cipky" tabindex="0" role="button"><rect x="${hx}" y="${gy}" width="${hw}" height="${gh}" class="sch-ram"/><defs><linearGradient id="schDuha"><stop offset="0" stop-color="#6a2fd0"/><stop offset=".2" stop-color="#2f6ae0"/><stop offset=".38" stop-color="#2fc0c0"/><stop offset=".52" stop-color="#3fbf3f"/><stop offset=".68" stop-color="#e8e02a"/><stop offset=".82" stop-color="#f08a1e"/><stop offset="1" stop-color="#d82a1e"/></linearGradient></defs>` +
    `<rect x="${hx}" y="${gy + gh + 3}" width="${hw}" height="9" fill="url(#schDuha)"/>`;
  const krivka = (vrchol, sirka, barva, carky) => { let d = ''; for (let nm = 400; nm <= 700; nm += 4) { const y = Math.exp(-Math.pow((nm - vrchol) / sirka, 2)); d += `${nm === 400 ? 'M' : 'L'}${hx + hw * (nm - 400) / 300} ${gy + gh - y * (gh - 12)} `; } return `<path d="${d}" fill="none" stroke="${barva}" stroke-width="3"${carky ? ' stroke-dasharray="6 5"' : ''}/>`; };
  k += krivka(420, 30, '#3a78e0') + krivka(534, 44, '#3fae5a') + krivka(564, 48, '#e04a3a') + krivka(498, 42, '#8a8f9c', true) +
    `<text class="sch-text sch-maly" x="${hx + 4}" y="${gy + gh + 26}">400 nm</text><text class="sch-text sch-maly" x="${hx + hw - 4}" y="${gy + gh + 26}" text-anchor="end">700 nm</text>` +
    `<text class="sch-text" x="${hx}" y="${gy - 22}">${t('Na které barvy světla jsou čípky citlivé')}</text><text class="sch-text sch-maly" x="${hx + hw * 0.33}" y="${gy + gh - 8}" text-anchor="middle" style="fill:#6a6f7c">${t('tyčinky')}</text></g>`;
  s += g + k;
  return { viewBox: '0 0 810 692', svg: s };
}

const LEZE = [
  null,
  { x: 337, y: 212, nazev: 'Levý zrakový nerv', vysledek: 'Levé oko nevidí vůbec, pravé vidí normálně.', priklad: 'Úraz, zánět nebo útlak zrakového nervu.', pole: [[1, 1], [0, 0]] },
  { x: 400, y: 282, nazev: 'Křížení zrakových nervů', vysledek: 'Obě oči přestanou vidět do stran – vypadnou obě zevní (spánkové) poloviny. Člověk vidí jako s klapkami na očích.', priklad: 'Typicky nádor podvěsku mozkového, který na křížení tlačí zespodu.', pole: [[1, 0], [0, 1]] },
  { x: 470, y: 322, nazev: 'Pravá zraková dráha za křížením', vysledek: 'Obě oči nevidí levou polovinu zorného pole.', priklad: 'Mrtvice, nádor nebo úraz v pravé polovině mozku.', pole: [[1, 0], [1, 0]] },
  { x: 352, y: 512, nazev: 'Levá zraková kůra', vysledek: 'Obě oči nevidí pravou polovinu zorného pole. Oči samy jsou přitom zdravé.', priklad: 'Nejčastěji mozková mrtvice v týlním laloku.', pole: [[0, 1], [0, 1]] }
];

function draha(leze) {
  const M = '#3d8fe0', O = '#f39c3d';          // modrá = levá polovina zorného pole, oranžová = pravá
  let s = '';
  s += `<rect x="150" y="14" width="250" height="26" fill="${M}"/><rect x="400" y="14" width="250" height="26" fill="${O}"/>` +
    `<text x="275" y="32" text-anchor="middle" fill="#fff" font-weight="600" font-size="14">${t('levá polovina zorného pole')}</text><text x="525" y="32" text-anchor="middle" fill="#fff" font-weight="600" font-size="14">${t('pravá polovina zorného pole')}</text>`;
  // paprsky ze zorného pole do očí (zkříží se v zornici)
  for (const ex of [300, 500]) s += `<path d="M${ex - 130} 44 L${ex} 96 L${ex + 26} 150" fill="none" stroke="${M}" stroke-width="2" opacity=".55"/><path d="M${ex + 130} 44 L${ex} 96 L${ex - 26} 150" fill="none" stroke="${O}" stroke-width="2" opacity=".55"/>`;
  // mozek při pohledu shora
  s += `<g data-cast="zrakova_draha" tabindex="0" role="button" aria-label="${t('Zraková dráha')}"><ellipse cx="400" cy="372" rx="212" ry="216" class="sch-mozek"/><path d="M400 200 V586" class="sch-mozek-cara"/>`;
  // dráhy: z každého oka dvě vlákna; nosní poloviny sítnic se kříží
  const cesta = (d, barva) => `<path d="${d}" fill="none" stroke="${barva}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += cesta('M286 168 Q300 240 392 276 Q330 300 292 352 Q300 440 358 512', O);          // levé oko, spánková půlka → levá kůra (pravé pole)
  s += cesta('M314 168 Q330 232 400 268 Q470 300 508 352 Q500 440 442 512', M);          // levé oko, nosní půlka → kříží → pravá kůra (levé pole)
  s += cesta('M486 168 Q470 232 400 268 Q330 300 292 352', O);                            // pravé oko, nosní půlka → kříží → levá strana
  s += cesta('M514 168 Q500 240 408 276 Q470 300 508 352', M);                            // pravé oko, spánková půlka → pravá strana
  s += `<ellipse cx="292" cy="354" rx="20" ry="13" fill="#fff" stroke="#888" stroke-width="2"/><ellipse cx="508" cy="354" rx="20" ry="13" fill="#fff" stroke="#888" stroke-width="2"/>`;
  s += `<path d="M330 540 Q352 486 396 500 V560 Q350 572 330 540 Z" fill="${O}" opacity=".85"/><path d="M470 540 Q448 486 404 500 V560 Q450 572 470 540 Z" fill="${M}" opacity=".85"/></g>`;
  // oči: sítnice obarvená podle toho, kterou půlku pole vidí
  for (const [ex, jm] of [[300, 'levé oko'], [500, 'pravé oko']]) {
    s += `<g data-cast="sitnice" tabindex="0" role="button" aria-label="${t('Sítnice')}"><circle cx="${ex}" cy="132" r="42" fill="#f4efe6" stroke="#888" stroke-width="2"/>` +
      `<path d="M${ex - 38} 140 A38 38 0 0 0 ${ex} 170" fill="none" stroke="${O}" stroke-width="9"/><path d="M${ex + 38} 140 A38 38 0 0 1 ${ex} 170" fill="none" stroke="${M}" stroke-width="9"/>` +
      `<ellipse cx="${ex}" cy="94" rx="20" ry="8" fill="#6b4424"/><ellipse cx="${ex}" cy="92" rx="8" ry="4" fill="#111"/></g><text class="sch-text sch-maly" x="${ex + (ex < 400 ? -52 : 52)}" y="128" text-anchor="${ex < 400 ? 'end' : 'start'}">${t(jm)}</text>`;
  }
  s += `<text class="sch-text sch-maly" x="400" y="118" text-anchor="middle">${t('nos')}</text>`;
  s += popis('zrakový nerv', 172, 232, 316, 220, 'end', 'nerv') + popis('křížení (chiasma)', 596, 262, 414, 274, 'start', 'zrakova_draha') + popis('přepojovací stanice', 172, 372, 274, 356, 'end', 'zrakova_draha') + popis('zraková kůra v týlu', 590, 560, 452, 536, 'start', 'zrakova_draha');
  // místa poškození
  for (let i = 1; i < LEZE.length; i++) { const L = LEZE[i];
    s += `<g class="sch-leze${leze === i ? ' aktivni' : ''}" data-leze="${i}" tabindex="0" role="button" aria-label="${t('Poškození')}: ${t(L.nazev)}"><circle cx="${L.x}" cy="${L.y}" r="15"/><text x="${L.x}" y="${L.y + 5}" text-anchor="middle">${i}</text></g>`; }
  // výsledné zorné pole obou očí
  const pole = leze ? LEZE[leze].pole : [[0, 0], [0, 0]];
  s += `<text class="sch-text" x="700" y="330" text-anchor="middle">${t('Co oči vidí')}</text>`;
  [[660, 'levé'], [760, 'pravé']].forEach(([cx, jm], i) => {
    s += `<g><path d="M${cx} 360 A40 40 0 0 0 ${cx} 440 Z" fill="${pole[i][0] ? '#15151a' : M}"/><path d="M${cx} 360 A40 40 0 0 1 ${cx} 440 Z" fill="${pole[i][1] ? '#15151a' : O}"/><circle cx="${cx}" cy="400" r="40" fill="none" stroke="#888" stroke-width="2"/>` +
      `<text class="sch-text sch-maly" x="${cx}" y="460" text-anchor="middle">${t(jm)}</text></g>`; });
  s += `<text class="sch-pozn" x="710" y="486" text-anchor="middle">${t(leze ? 'černá = výpadek' : 'klepněte na číslo')}</text>`;
  return { viewBox: '0 0 820 600', svg: s };
}

class Schemata {
  constructor(v) {
    this.jeviste = v.jeviste; this.naZmenu = v.naZmenu || (() => {}); this.naCast = v.naCast || (() => {});
    this.ktere = 'zepredu'; this.leze = 0; this.zvyrazni = null;
    v.jeviste.classList.add('schema-jeviste');
    const akce = e => {
      const l = e.target.closest('[data-leze]');
      if (l) { const n = +l.dataset.leze; this.leze = this.leze === n ? 0 : n; this.kresli(); this.naZmenu({});
        const znovu = this.jeviste.querySelector(`[data-leze="${n}"]`); if (znovu) znovu.focus({ preventScroll: true });   // překreslení nahradilo SVG – vrátit fokus
        return; }
      const c = e.target.closest('[data-cast]');
      if (c) { this.zvyrazni = c.dataset.cast; this.oznac(); this.naCast(c.dataset.cast); }
    };
    v.jeviste.addEventListener('click', akce);
    v.jeviste.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); akce(e); } });
  }
  nastav(z, varianta) {
    if (varianta && NAZVY[varianta]) this.ktere = varianta;
    this.zvyrazni = (z && z.zvyrazni) || null; this.leze = 0;
    this.kresli();
    if (this._ovl) this._ovl();
    this.naZmenu({});
  }
  ovladani(lista, spodek, varianta) {
    if (varianta && NAZVY[varianta]) this.ktere = varianta;
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      lista.append(POM.prepinac(Object.keys(NAZVY).map(id => [id, NAZVY[id]]), this.ktere, id => { this.ktere = id; this.zvyrazni = null; this.leze = 0; this.kresli(); this.naZmenu({ kontext: { typ: 'scena', id: 'schema:' + id } }); }, 'Schéma'));
      spodek.append(h('span', { class: 'pozn', text: 'Klepnutím na část schématu zobrazíte její popis.' }));
    };
    this._ovl = stavej; stavej();
    if (!this.jeviste.firstChild) this.kresli();
  }
  kresli() {
    const d = this.ktere === 'sitnice' ? sitnice() : this.ktere === 'draha' ? draha(this.leze) : zepredu();
    this.jeviste.innerHTML = `<svg class="schema" viewBox="${d.viewBox}" role="img" aria-label="${t(NAZVY[this.ktere])}"><defs>` +
      `<marker id="schSipka" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="#3d9be0"/></marker>` +
      `<marker id="schSipkaZ" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="#e8a920"/></marker></defs>${d.svg}</svg>`;
    this.oznac();
  }
  oznac() { this.jeviste.querySelectorAll('[data-cast]').forEach(e => e.classList.toggle('zvyrazneno', e.dataset.cast === this.zvyrazni)); }
  info(el) {
    el.textContent = '';
    if (this.ktere === 'zepredu') el.append(h('h3', { text: 'Oko zepředu, víčka a slzy' }),
      h('p', { text: 'Slzy vznikají ve slzné žláze nad zevním koutkem. Každé mrknutí je rozetře po oku a posune k vnitřnímu koutku, kde je slzné body odsají do nosu. Olej z Meibomových žláz ve víčkách brání jejich vysychání.' }),
      h('p', { class: 'pozn', text: 'Žlutě jsou zakresleny žlázky ukryté uvnitř víček, modře cesta slz.' }));
    else if (this.ktere === 'sitnice') el.append(h('h3', { text: 'Sítnice pod mikroskopem' }),
      h('p', { text: 'Sítnice je tenká jako list papíru, a přesto má několik vrstev buněk. Překvapivě je „obráceně“: světlo musí nejdřív projít vrstvami nervových buněk, než dopadne na tyčinky a čípky úplně vzadu. Ty se opírají o tmavý pigmentový epitel, který je živí a pohlcuje přebytečné světlo.' }),
      h('p', { text: 'Signál pak putuje zpět: z tyčinek a čípků přes bipolární buňky do gangliových buněk, jejichž vlákna se sbíhají k terči a tvoří zrakový nerv. Na 126 milionů světločivných buněk připadá jen asi 1,2 milionu vláken – sítnice obraz už sama předzpracuje a zhustí.' }),
      h('p', { class: 'pozn', text: 'Graf vlevo: čípky jsou natěsnané ve fovee, tyčinky kolem ní; ve slepé skvrně nejsou žádné. Graf vpravo: tři druhy čípků a tyčinky jsou citlivé na různé barvy světla.' }));
    else {
      el.append(h('h3', { text: 'Zraková dráha' }),
        h('p', { text: 'Světlo z levé poloviny zorného pole (modře) dopadá v obou očích na pravou polovinu sítnice. V křížení přejdou vlákna z nosních polovin sítnic na druhou stranu, takže vše, co vidíme vlevo, skončí v pravé polovině mozku – a naopak.' }));
      if (this.leze) { const L = LEZE[this.leze]; el.append(h('div', { class: 'ramecek pozor' }, h('h3', { text: T('Poškození') + ' ' + this.leze + ': ' + T(L.nazev) }), h('p', { text: L.vysledek }), h('p', { class: 'pozn', text: L.priklad }))); }
      else el.append(h('p', { class: 'pozn', text: 'Klepněte na číslo ve schématu a uvidíte, co se stane se zorným polem, když se dráha v tom místě poškodí.' }));
    }
  }
  velikost() {}
}

root.OKO_SCHEMATA = { Schemata, NAZVY, LEZE };
})(typeof self !== 'undefined' ? self : this);
