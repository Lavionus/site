/* ============================================================
   stopy_zvirat/mereni.js – měření stopy na fotce podle mince nebo jiné známé délky
   nebo podle čtyř rohů karty či papíru (fotka smí být šikmo, viz narovnani.js)
   Fotka se nikam neposílá. Body: R1–R4 = rohy předmětu, A,B (a C,E napříč mincí) = měřítko, D1,D2 = délka, S1,S2 = šířka stopy.
   ============================================================ */
(function () {
  'use strict';
  const { S, $, $$, esc, n2, optDruhy, cisloZ, prepni, zmenVstup, PRIKAZY, jenZadni, KRESLI, najdi } = window.STOPY, J = window.STOPY_JADRO, K = window.STOPY_KRESBY, H4 = window.STOPY_NAROVNANI;
  const BARVA = { R1: '#2f7ff0', R2: '#2f7ff0', R3: '#2f7ff0', R4: '#2f7ff0', A: '#2f7ff0', B: '#2f7ff0', C: '#2f7ff0', E: '#2f7ff0', D1: '#ff8a1f', D2: '#ff8a1f', S1: '#23b45d', S2: '#23b45d' };
  const POPIS = { R1: 'Roh 1, začátek delší strany', R2: 'Roh 2, konec delší strany', R3: 'Roh 3', R4: 'Roh 4', A: 'Měřítko, začátek', B: 'Měřítko, konec', C: 'Mince napříč, začátek', E: 'Mince napříč, konec', D1: 'Špička prostředních prstů', D2: 'Zadní okraj mozolu', S1: 'Šířka, levý kraj', S2: 'Šířka, pravý kraj' };
  const F = { data: null, w: 1200, h: 900, body: null, pohled: null, gps: null, ukazka: true, predmet: 'kc20', verze: 0, puvodni: null };
  const svg = $('foto');

  /** Ukázková fotka: liščí stopa a dvacetikoruna, 10 px = 1 mm. */
  function ukazka() {
    const st = K.stopa(najdi('liska'), 'p', 'L'), C = { srst: '#a5906c', mozol: '#4a3a26', drap: '#241b0f' }; let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, Z = [];
    for (let i = 0; i < 260; i++) Z.push(`<ellipse cx="${n2(rnd() * 1200)}" cy="${n2(rnd() * 900)}" rx="${n2(2 + rnd() * 9)}" ry="${n2(1 + rnd() * 5)}" fill="${rnd() > 0.5 ? '#b89f73' : '#d8c59c'}" opacity=".6"/>`);
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#c7b186"/>${Z.join('')}<g transform="translate(470 450) rotate(-12) scale(10)">${st.prvky.map(p => `<path d="${K.cesta(p.body)}" fill="${C[p.typ] || C.mozol}" opacity="${p.typ === 'srst' ? 0.35 : 1}"/>`).join('')}</g><circle cx="917" cy="607" r="131" fill="#7d6a48" opacity=".6"/><circle cx="910" cy="600" r="130" fill="#d3a640"/><circle cx="910" cy="600" r="112" fill="none" stroke="#a97f27" stroke-width="5"/><text x="910" y="625" font-family="Arial" font-size="70" font-weight="700" text-anchor="middle" fill="#8b671b">20 Kč</text></svg>`;
    const u = -12 * Math.PI / 180, m = st.mira, R = (x, y) => [470 + 10 * (x * Math.cos(u) - y * Math.sin(u)), 450 + 10 * (x * Math.sin(u) + y * Math.cos(u))];
    F.verze++; Object.assign(F, { data: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s), w: 1200, h: 900, gps: null, ukazka: true, predmet: 'kc20', puvodni: null, body: { R1: [780, 470], R2: [1040, 470], R3: [1040, 730], R4: [780, 730], A: [780, 600], B: [1040, 600], C: [910, 470], E: [910, 730], D1: R(0, m.y), D2: R(0, m.y + m.h), S1: R(m.x, 0), S2: R(m.x + m.w, 0) } });
    F.pohled = null; $('fPredmet').value = 'kc20'; $('fDruh').value = ''; kresli();
  }
  /** Ukázka zešikma: rovina s liščí stopou a platební kartou promítnutá jako z telefonu drženého šikmo. */
  async function ukazkaSikmo() {
    const st = K.stopa(najdi('liska'), 'p', 'L'), m = st.mira, C = { srst: '#a5906c', mozol: '#4a3a26', drap: '#241b0f' }, X = [70, 95], Q = [130, 62, 85.6, 53.98]; let r = 11; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, Z = [];
    for (let i = 0; i < 300; i++) Z.push(`<ellipse cx="${n2(rnd() * 240)}" cy="${n2(rnd() * 180)}" rx="${n2(0.3 + rnd() * 1.8)}" ry="${n2(0.2 + rnd())}" fill="${rnd() > 0.5 ? '#b89f73' : '#d8c59c'}" opacity=".6"/>`);
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 240 180"><rect width="240" height="180" fill="#c7b186"/>${Z.join('')}<g transform="translate(${X})">${st.prvky.map(p => `<path d="${K.cesta(p.body)}" fill="${C[p.typ] || C.mozol}" opacity="${p.typ === 'srst' ? 0.35 : 1}"/>`).join('')}</g><rect x="${Q[0]}" y="${Q[1]}" width="${Q[2]}" height="${Q[3]}" fill="#2f6f8f"/><rect x="${Q[0]}" y="${Q[1] + 8}" width="${Q[2]}" height="10" fill="#1c2b33"/><rect x="${Q[0] + 8}" y="${Q[1] + 28}" width="13" height="10" fill="#d8b35a"/></svg>`;
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await im.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 1200, 900);
    const HF = H4.homografie([[0, 0], [1200, 0], [1200, 900], [0, 900]], [[190, 150], [980, 60], [1290, 800], [-60, 890]]), o = H4.vyrez({ data: g.getImageData(0, 0, 1200, 900).data, w: 1200, h: 900 }, H4.inverze(HF), { x0: 0, y0: 0, mm: 1, w: 1200, h: 900 });
    g.putImageData(new ImageData(o.data, 1200, 900), 0, 0); const F5 = (x, y) => H4.zobraz(HF, [x * 5, y * 5]), b = vychozi(1200, 900);
    Object.assign(b, { R1: F5(Q[0], Q[1]), R2: F5(Q[0] + Q[2], Q[1]), R3: F5(Q[0] + Q[2], Q[1] + Q[3]), R4: F5(Q[0], Q[1] + Q[3]), D1: F5(X[0], X[1] + m.y), D2: F5(X[0], X[1] + m.y + m.h), S1: F5(X[0] + m.x, X[1]), S2: F5(X[0] + m.x + m.w, X[1]) });
    F.verze++; Object.assign(F, { data: c.toDataURL('image/jpeg', 0.92), w: 1200, h: 900, gps: null, ukazka: true, puvodni: null, predmet: 'r_karta', body: b, pohled: null }); $('fPredmet').value = 'r_karta'; $('fDruh').value = ''; kresli();
  }
  const vychozi = (w, h) => { const k = Math.min(w, h), X = w * 0.4, Y = h / 2, x = w * 0.75, r = k * 0.08, q = k * 0.13; return { R1: [x - q * 1.3, Y - q], R2: [x + q * 1.3, Y - q], R3: [x + q * 1.3, Y + q], R4: [x - q * 1.3, Y + q], A: [x - r, Y], B: [x + r, Y], C: [x, Y - r], E: [x, Y + r], D1: [X, Y - k * 0.2], D2: [X, Y + k * 0.2], S1: [X - k * 0.16, Y], S2: [X + k * 0.16, Y] }; };

  /** Zmenší fotku na nejvýš max px → {data (JPEG), w, h}. */
  async function zmensi(soubor, max) {
    const u = URL.createObjectURL(soubor), im = new Image(); im.src = u;
    try { await im.decode(); const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return { data: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height }; } finally { URL.revokeObjectURL(u); }
  }
  const gpsZ = async s => { try { return J.gpsZJpegu(await s.slice(0, 400000).arrayBuffer()); } catch (e) { return null; } };
  window.STOPY.zmensi = zmensi; window.STOPY.gpsZ = gpsZ;

  const rohy = () => /^r_/.test(F.predmet), R4 = () => ['R1', 'R2', 'R3', 'R4'].map(k => F.body[k]);
  const strany = () => { if (F.predmet === 'r_vlastni') return [cisloZ($('fStrA').value, { mm: 1 }), cisloZ($('fStrB').value, { mm: 1 })]; const q = H4.OBDELNIKY.find(p => p[0] === F.predmet); return [q[2], q[3]]; };
  const mince = () => /^(kc|e)\d/.test(F.predmet), delkaMm = () => F.predmet === 'jine' ? cisloZ($('fDelka').value, { mm: 1 }) : J.PREDMETY.find(p => p[0] === F.predmet)[2];
  const vidim = k => rohy() ? !/^[ABCE]$/.test(k) : /^R/.test(k) ? false : mince() || (k !== 'C' && k !== 'E');
  function vypocet() {
    const b = F.body;
    if (rohy()) {   // měří se v rovině předmětu, ne na fotce
      const [a, c] = strany(), R = R4(); if (!(a > 0 && c > 0)) return null; const delka = H4.rozmer(R, a, c, b.D1, b.D2), sirka = H4.rozmer(R, a, c, b.S1, b.S2); if (!delka || !sirka) return null;
      const L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), d = L(R[0], R[1]) + L(R[2], R[3]), k = L(R[1], R[2]) + L(R[3], R[0]); return { m: { mm: a / Math.max(1, d / 2), sklon: 0 }, delka, sirka, H: H4.zRohu(R, a, c), prohozene: a > c * 1.15 && d < k * 0.75 };
    }
    const m = J.meritko(b.A, b.B, delkaMm(), mince() ? b.C : null, mince() ? b.E : null); if (!m) return null;
    return { m, delka: J.delkaNa(m, b.D1, b.D2), sirka: J.delkaNa(m, b.S1, b.S2) };
  }
  function pohledCely() { const r = svg.getBoundingClientRect(), a = (r.width || 800) / (r.height || 600), k = Math.max(F.w / a, F.h) * 1.02; F.pohled = { w: k * a, h: k, x: (F.w - k * a) / 2, y: (F.h - k) / 2 }; }
  function prilozena(v) {
    const d = najdi($('fDruh').value); if (!d || !v) return ''; const noha = $('fNoha').value === 'z' && jenZadni(d) ? 'z' : 'p', b = F.body, st = window.STOPY.stopa(d, noha, $('fStrana').value);
    if (v.H) {   // kresba položená do roviny předmětu a promítnutá zpátky na fotku
      const p = H4.zobraz(v.H, b.D1), q = H4.zobraz(v.H, b.D2), I = H4.inverze(v.H), u = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2, c = Math.cos(u), s = Math.sin(u), X = (p[0] + q[0]) / 2, Y = (p[1] + q[1]) / 2, sila = n2(F.pohled.w / 900) || 0.1;
      return st.prvky.map(e => { const d = K.cesta(e.body.map(([x, y]) => H4.zobraz(I, [X + x * c - y * s, Y + x * s + y * c]))); return `<path d="${d}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width="${2 * sila}"/><path d="${d}" fill="none" stroke="#d0103a" stroke-width="${sila}"/>`; }).join('');
    }
    const x = (b.D1[0] + b.D2[0]) / 2, y = (b.D1[1] + b.D2[1]) / 2, u = Math.atan2(b.D2[1] - b.D1[1], b.D2[0] - b.D1[0]) * 180 / Math.PI - 90, k = 1 / v.m.mm;
    return `<g transform="translate(${n2(x)} ${n2(y)}) rotate(${n2(u)}) scale(${k.toFixed(4)})">${st.prvky.map(p => `<path d="${K.cesta(p.body)}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-width="${n2(1.8 * v.m.mm * F.pohled.w / 900 + 0.0001) || 0.1}"/><path d="${K.cesta(p.body)}" fill="none" stroke="#d0103a" stroke-width="${n2(1.8 * v.m.mm * F.pohled.w / 900 / 2) || 0.05}"/>`).join('')}</g>`;
  }
  /** Fotka se do SVG vkládá jen při změně, aby při tažení neblikala; do druhé skupiny se kreslí body. */
  function obrazek(s) { if (s.dataset.foto === String(F.verze)) return; s.dataset.foto = F.verze; s.innerHTML = `<image href="${esc(F.data)}" width="${F.w}" height="${F.h}"/><g></g>`; }
  function kresli() {
    if (!F.body) return ukazka(); if (!F.pohled) pohledCely();
    const p = F.pohled, r = svg.getBoundingClientRect(), k = p.w / (r.width || 800), b = F.body, v = vypocet(); svg.setAttribute('viewBox', `${n2(p.x)} ${n2(p.y)} ${n2(p.w)} ${n2(p.h)}`);
    const cara = (a, c) => `<path d="M${b[a].map(n2).join(' ')}L${b[c].map(n2).join(' ')}" stroke="#000" stroke-opacity=".45" stroke-width="${n2(4 * k)}"/><path d="M${b[a].map(n2).join(' ')}L${b[c].map(n2).join(' ')}" stroke="${BARVA[a]}" stroke-width="${n2(2 * k)}"/>`;
    const bod = q => `<g class="bod" data-bod="${q}" tabindex="0" role="slider" aria-label="${POPIS[q]}" aria-valuenow="${Math.round(b[q][0])}" aria-valuetext="${Math.round(b[q][0])}, ${Math.round(b[q][1])}" style="cursor:grab"><circle cx="${n2(b[q][0])}" cy="${n2(b[q][1])}" r="${n2(19 * k)}" fill="transparent"/><circle cx="${n2(b[q][0])}" cy="${n2(b[q][1])}" r="${n2(9 * k)}" fill="${BARVA[q]}" fill-opacity=".25" stroke="${BARVA[q]}" stroke-width="${n2(2.6 * k)}"/><circle cx="${n2(b[q][0])}" cy="${n2(b[q][1])}" r="${n2(1.6 * k)}" fill="#fff"/></g>`;
    const akt = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.bod : null;
    obrazek(svg); svg.lastElementChild.innerHTML = `${prilozena(v)}${rohy() ? cara('R1', 'R2').replace(/stroke-width="[\d.]+"/g, `stroke-width="${n2(4.5 * k)}"`) + cara('R2', 'R3') + cara('R3', 'R4') + cara('R4', 'R1') : cara('A', 'B')}${mince() ? cara('C', 'E') : ''}${cara('D1', 'D2')}${cara('S1', 'S2')}${Object.keys(BARVA).filter(vidim).map(bod).join('')}`;
    if (akt) { const e = svg.querySelector(`[data-bod="${akt}"]`); if (e) e.focus({ preventScroll: true }); }
    $('fVlastni').hidden = F.predmet !== 'jine'; $('fObdelnik').hidden = F.predmet !== 'r_vlastni'; $('fRohy').hidden = !rohy(); $('fNarovnej').disabled = !v || !!F.puvodni; $('fPuvodni').hidden = !F.puvodni; $('fNoha').disabled = !($('fDruh').value && jenZadni(najdi($('fDruh').value)));
    const cm = q => J.cislo(q.mm / 10, q.mm < 30 ? 2 : 1), ch = q => J.cislo(Math.max(0.5, q.chyba) / 10, 2);
    $('fVysledek').innerHTML = v ? `<span>Délka</span> <b>${cm(v.delka)} cm</b> <span>± ${ch(v.delka)}</span><br><span>Šířka</span> <b>${cm(v.sirka)} cm</b> <span>± ${ch(v.sirka)}</span>${v.prohozene ? '<br><span class="var">Silná modrá čára má ležet na delší straně. Zkuste „Otočit o roh“.</span>' : ''}${v.m.sklon > 12 ? `<br><span class="var">Mince vychází jako ovál: fotka je asi ${Math.round(v.m.sklon)}° šikmo a míry jsou nepřesné. Přesněji to jde se čtyřmi rohy karty nebo papíru.</span>` : ''}${F.ukazka ? '<br><span class="pozn">Teď vidíte ukázku. Vyberte vlastní fotku.</span>' : ''}` : rohy() ? '<span class="var">Rohy netvoří obdélník viděný shora. Posuňte je po obvodu předmětu dokola a zkontrolujte jeho strany.</span>' : '<span class="var">Zadejte délku mezi modrými body.</span>';
    return v;
  }
  function lupa(q) {
    const l = $('lupa'); if (!q) { l.hidden = true; return; } const [x, y] = F.body[q], r = svg.getBoundingClientRect(), w = F.pohled.w / r.width * 50, px = (x - F.pohled.x) / F.pohled.w;
    l.hidden = false; l.style.left = px < 0.5 ? 'auto' : '10px'; l.style.right = px < 0.5 ? '10px' : 'auto';
    const s = l.firstElementChild; obrazek(s); s.setAttribute('viewBox', `${n2(x - w / 2)} ${n2(y - w / 2)} ${n2(w)} ${n2(w)}`);
    s.lastElementChild.innerHTML = `<path d="M${n2(x - w / 2)} ${n2(y)}h${n2(w)}M${n2(x)} ${n2(y - w / 2)}v${n2(w)}" stroke="${BARVA[q]}" stroke-width="${n2(w / 90)}"/>`;
  }
  /* ---------- tažení, posun, přiblížení ---------- */
  const T = { bod: null, prsty: new Map(), zac: null };
  const naFotce = e => { const r = svg.getBoundingClientRect(), p = F.pohled; return [p.x + (e.clientX - r.left) / r.width * p.w, p.y + (e.clientY - r.top) / r.height * p.h]; };
  function zoom(k, sx, sy) { if (!k) { pohledCely(); return kresli(); } const p = F.pohled, w = Math.min(F.w * 6, Math.max(F.w / 40, p.w / k)), z = w / p.w; if (sx == null) { sx = p.x + p.w / 2; sy = p.y + p.h / 2; } F.pohled = { x: sx - (sx - p.x) * z, y: sy - (sy - p.y) * z, w, h: p.h * z }; kresli(); }
  svg.addEventListener('pointerdown', e => {
    if (!F.pohled) return; T.prsty.set(e.pointerId, [e.clientX, e.clientY]); try { svg.setPointerCapture(e.pointerId); } catch (x) { /* už puštěno */ }
    const g = e.target.closest('[data-bod]'); T.bod = null; if (T.prsty.size === 1 && g) { T.bod = g.dataset.bod; const m = naFotce(e); T.odst = [F.body[T.bod][0] - m[0], F.body[T.bod][1] - m[1]]; g.focus({ preventScroll: true }); lupa(T.bod); e.preventDefault(); }
  });
  svg.addEventListener('pointermove', e => {
    const st = T.prsty.get(e.pointerId); if (!st) return; const p = F.pohled, r = svg.getBoundingClientRect();
    if (T.prsty.size === 2) { const J2 = [...T.prsty.entries()].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(st[0] - J2[0], st[1] - J2[1]), b = Math.hypot(e.clientX - J2[0], e.clientY - J2[1]); T.prsty.set(e.pointerId, [e.clientX, e.clientY]); if (a > 5) zoom(b / a, p.x + ((e.clientX + J2[0]) / 2 - r.left) / r.width * p.w, p.y + ((e.clientY + J2[1]) / 2 - r.top) / r.height * p.h); return; }
    if (T.bod) { const m = naFotce(e); F.body[T.bod] = [Math.max(0, Math.min(F.w, m[0] + T.odst[0])), Math.max(0, Math.min(F.h, m[1] + T.odst[1]))]; kresli(); lupa(T.bod); } else { p.x -= (e.clientX - st[0]) / r.width * p.w; p.y -= (e.clientY - st[1]) / r.height * p.h; kresli(); }
    T.prsty.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const konec = e => { T.prsty.delete(e.pointerId); T.bod = null; lupa(null); };
  svg.addEventListener('pointerup', konec); svg.addEventListener('pointercancel', konec);
  svg.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, ...naFotce(e)); }, { passive: false });
  svg.addEventListener('keydown', e => { const g = e.target.closest('[data-bod]'), s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!g || !s) return; e.preventDefault(); const k = F.pohled.w / svg.getBoundingClientRect().width * (e.shiftKey ? 10 : 1), b = F.body[g.dataset.bod]; F.body[g.dataset.bod] = [Math.max(0, Math.min(F.w, b[0] + s[0] * k)), Math.max(0, Math.min(F.h, b[1] + s[1] * k))]; kresli(); });
  $$('[data-zoom]').forEach(b => b.addEventListener('click', () => zoom(+b.dataset.zoom)));
  new ResizeObserver(() => { if (S.pohled === 'zmerit' && F.body) { pohledCely(); kresli(); } }).observe(svg);

  async function nacti(s) {
    if (!s) return; try { const o = await zmensi(s, 2200), g = await gpsZ(s); F.verze++; Object.assign(F, { data: o.data, w: o.w, h: o.h, body: vychozi(o.w, o.h), pohled: null, gps: g, ukazka: false, puvodni: null }); kresli(); } catch (e) { Dialog.chyba('Fotku se nepodařilo otevřít. Zkuste JPEG nebo PNG.'); }
  }
  /** Překreslí fotku kolmo shora; body se přenesou s ní, takže míry zůstanou stejné. */
  async function narovnej() {
    const v = vypocet(); if (!v || !v.H || F.puvodni) return; const [a, c] = strany(), im = new Image(); im.src = F.data; await im.decode(); const p = document.createElement('canvas'); p.width = F.w; p.height = F.h; const g = p.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, F.w, F.h);
    const B = F.body, o = H4.okno(v.H, ['R1', 'R2', 'R3', 'R4', 'D1', 'D2', 'S1', 'S2'].map(k => B[k]), a, c, 0.2, 1600), q = H4.vyrez({ data: g.getImageData(0, 0, F.w, F.h).data, w: F.w, h: F.h }, H4.inverze(v.H), o), nove = Object.assign(vychozi(o.w, o.h));
    for (const k of ['R1', 'R2', 'R3', 'R4', 'D1', 'D2', 'S1', 'S2']) { const m = H4.zobraz(v.H, B[k]); nove[k] = [(m[0] - o.x0) / o.mm, (m[1] - o.y0) / o.mm]; }
    p.width = o.w; p.height = o.h; g.putImageData(new ImageData(q.data, o.w, o.h), 0, 0); F.puvodni = { data: F.data, w: F.w, h: F.h, body: B }; F.verze++; Object.assign(F, { data: p.toDataURL('image/jpeg', 0.9), w: o.w, h: o.h, body: nove, pohled: null }); kresli();
  }
  $('fPredmet').innerHTML = J.PREDMETY.concat(H4.OBDELNIKY).map(p => `<option value="${p[0]}">${esc(p[1])}</option>`).join(''); $('fDruh').innerHTML = optDruhy('žádnou');
  $('fPredmet').addEventListener('change', e => { F.predmet = e.target.value; kresli(); }); for (const id of ['fDelka', 'fStrA', 'fStrB']) $(id).addEventListener('input', kresli); for (const id of ['fDruh', 'fNoha', 'fStrana']) $(id).addEventListener('change', kresli);
  $('fSoubor').addEventListener('change', e => { nacti(e.target.files[0]); e.target.value = ''; });
  const cm = q => Math.round(q.mm) / 10;
  Object.assign(PRIKAZY, {
    fotka: () => $('fSoubor').click(), ukazka, ukazkaSikmo: () => ukazkaSikmo().catch(() => Dialog.chyba('Ukázku se nepodařilo vykreslit.')), narovnej: () => narovnej().catch(() => Dialog.chyba('Fotku se nepodařilo narovnat. Zkuste menší fotku.')),
    puvodniFoto: () => { if (F.puvodni) { F.verze++; Object.assign(F, F.puvodni, { puvodni: null, pohled: null }); kresli(); } }, otocRoh: () => { const b = F.body; [b.R1, b.R2, b.R3, b.R4] = [b.R2, b.R3, b.R4, b.R1]; kresli(); },
    urciFoto: () => { const v = vypocet(); if (!v) return Dialog.chyba('Nejdřív nastavte modré body a velikost předmětu.'); const d = najdi($('fDruh').value); S.vstup = Object.assign({}, S.vstup.tvar ? { tvar: S.vstup.tvar } : {}, d ? { tvar: d.tvar } : {}); prepni('urcit'); zmenVstup({ delka: cm(v.delka), sirka: cm(v.sirka) }); Dialog.info('Rozměry jsou přenesené. Zkontrolujte tvar otisku a doplňte prsty a drápy.'); },
    fotoDenik: async () => { const v = vypocet(); window.STOPY.novyNalez({ druh: $('fDruh').value, jistota: 'nevim', delka: v ? cm(v.delka) : null, sirka: v ? cm(v.sirka) : null, gpsFoto: F.gps, fotky: F.ukazka ? [] : [F.data] }); },
  });
  KRESLI.zmerit = kresli; window.STOPY.mereni = { F, vypocet, kresli };
})();
