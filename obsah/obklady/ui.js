/* Kladečský plán obkladů – stránka: plátno, panely, projekty, výstupy.
   Projekt je v localStorage 'webapp_obklady' (rozpracovaný), 'webapp_obklady_projekty' (moje), 'webapp_obklady_gui' (zobrazení). */
(function () {
  'use strict';
  const O = window.OBKLADY, MI = window.OBKLADY_MISTNOST, V = window.OBKLADY_VYKRES, P = window.PAPIR, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tr = s => (window.I18N ? I18N.preloz(s) : s), { c1, cis } = V, r1 = v => Math.round(v * 10) / 10;
  const KLIC = 'webapp_obklady', KMOJE = 'webapp_obklady_projekty', KGUI = 'webapp_obklady_gui';
  const MOJE = () => { const M = cti(KMOJE, []); return (Array.isArray(M) ? M : []).filter(x => x && typeof x === 'object' && typeof x.data === 'string'); };   // vadné záznamy se přeskočí
  const cti = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  let plno = false;
  const pis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); plno = false; return true; } catch (e) { if (!plno) Dialog.chyba('Projekt se neukládá, úložiště prohlížeče je plné nebo vypnuté. Uložte ho do souboru.'); plno = true; return false; } };

  let pr = null, RR = [], N = null, klice = [];                 // projekt, rozložení ploch, nákup, otisky pro přepočet
  let hist = [], hpos = -1;
  const gui = Object.assign({ cisla: true, rezane: true, koty: true, osy: false, linka: true, listy: true, poradi: false, magnet: true, zal: 'souhrn' }, cti(KGUI, {}));
  let nastroj = 'vzor', vyb = null, zvyr = null;                // vyb = {typ:'otvor'|'pas'|'dil', id} | {typ:'bod', i}; zvyr = číslo kusu
  const haky = { vse: [], prikazy: {}, kresli: [] };            // doplňuje profi.js
  const pohled = { k: 0.2, x: 0, y: 0, sedi: true };
  const pl = () => pr.plochy[pr.aktivni], R = () => RR[pr.aktivni], mat = id => O.podleId(pr.materialy, id);
  const jeHex = () => mat(pl().mat).tvar === 'sestihran', jeDva = () => !jeHex() && !!O.VZORY[pl().vzor].dva;

  /* ---------- přepočet ---------- */
  function prepocti(jenAktivni) {
    const m = JSON.stringify(pr.materialy);
    pr.plochy.forEach((p, i) => { if (jenAktivni && i !== pr.aktivni) return; const k = JSON.stringify(p) + m; if (klice[i] !== k || !RR[i]) { RR[i] = O.rozloz(p, pr.materialy); klice[i] = k; } });
    RR.length = klice.length = pr.plochy.length;
  }
  let casN = 0;
  function nakup() { clearTimeout(casN); casN = 0; N = MI.nakup(pr, RR); vypisNakup(); vypisSouhrn(); kresliBrzy(); for (const f of haky.vse) f(); }

  /* ---------- historie a ukládání ---------- */
  function zapamatuj() { const s = JSON.stringify(pr); if (hist[hpos] === s) return false; hist = hist.slice(Math.max(0, hpos - 80), hpos + 1); hist.push(s); hpos = hist.length - 1; return true; }
  function uloz(jenAkt) {
    pis(KLIC, pr); if (jenAkt) return;
    const M = MOJE().filter(x => x.id !== pr.id); M.unshift({ id: pr.id, nazev: pr.nazev, cas: Date.now(), data: JSON.stringify(pr) }); pis(KMOJE, M.slice(0, 200));
  }
  /** Po každé dokončené změně. */
  function hotovo(o = {}) { prepocti(); if (zapamatuj() && !o.neukladat) uloz(); vse(); }
  function vrat(d) { if (!hist[hpos + d]) return; hpos += d; pr = JSON.parse(hist[hpos]); vyb = null; prepocti(); uloz(); vse(); }
  function nactiProjekt(x, o = {}) { pr = x; RR = []; klice = []; hist = []; hpos = -1; vyb = null; zvyr = null; pohled.sedi = true; prepocti(); zapamatuj(); if (!o.neukladat) uloz(); vse(); }

  /* ---------- plátno ---------- */
  const svg = $('plan'), sir = () => svg.clientWidth || 600, vys = () => svg.clientHeight || 400;
  const naObr = (x, y) => [x * pohled.k + pohled.x, -y * pohled.k + pohled.y], zObr = (x, y) => [(x - pohled.x) / pohled.k, -(y - pohled.y) / pohled.k];
  const uzky = () => sir() < 520;
  function sedni() {
    const b = O.box(pl().body), W = b[2] - b[0], H = b[3] - b[1], kot = gui.koty, l = kot ? (uzky() ? 44 : 78) : 22, d = kot ? (uzky() ? 62 : 84) : 34, h = uzky() ? 64 : 48, p = uzky() ? 48 : 54;
    pohled.k = Math.max(0.002, Math.min((sir() - l - p) / W, (vys() - d - h) / H)); pohled.x = l + (sir() - l - p - W * pohled.k) / 2 - b[0] * pohled.k; pohled.y = h + (vys() - d - h - H * pohled.k) / 2 + b[3] * pohled.k;
  }
  function priblizit(f, x = sir() / 2, y = vys() / 2) { const k = O.cl(pohled.k * f, 0.005, 6), g = k / pohled.k; pohled.x = x - (x - pohled.x) * g; pohled.y = y - (y - pohled.y) * g; pohled.k = k; pohled.sedi = false; kresli(); }

  const cesty = new WeakMap();
  const cesta = K => K.map(Q => 'M' + Q.map(q => r2(q[0]) + ' ' + r2(q[1])).join('L') + 'Z').join(''), r2 = v => Math.round(v * 100) / 100;
  function odstin(b, i) { const k = [0, 0.05, -0.05][i], n = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(s => { const c = (n >> s) & 255; return Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)).toString(16).padStart(2, '0'); }).join(''); }
  /** Dlaždice slité do několika cest podle barvy – i tisíce kusů se tak kreslí plynule. */
  function skladba(r) {
    if (cesty.has(r)) return cesty.get(r);
    const B = new Map(), rez = [], uz = [];
    for (const d of r.dlazdice) { const s = d.klic; let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; h = (Math.imul(h ^ (h >>> 13), 2654435761) >>> 0) % 3; const b = odstin(d.m.barva, h); for (const k of d.kusy) { const c = cesta(k.O); if (!B.has(b)) B.set(b, []); B.get(b).push(c); if (!d.cela) (k.uzky ? uz : rez).push(c); } }
    const v = { barvy: [...B].map(([b, c]) => [b, c.join('')]), rez: rez.join(''), uz: uz.join('') }; cesty.set(r, v); return v;
  }
  function kota(x1, y1, x2, y2, t, svisle) {
    const st = svisle ? `transform="rotate(-90 ${r1(x1 - 5)} ${r1((y1 + y2) / 2)})"` : '', L = svisle ? Math.abs(y2 - y1) : Math.abs(x2 - x1), tx = svisle ? x1 - 5 : (x1 + x2) / 2, ty = svisle ? (y1 + y2) / 2 : y1 - 5;
    const z = (x, y) => `M${r1(x - 4)} ${r1(y + 4)}l8 -8`; if (L < 3) return '';
    return `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}${z(x1, y1)}${z(x2, y2)}" fill="none" stroke="var(--text-muted)" stroke-width="1"/>` + (L > t.length * 6.2 + 4 ? `<text x="${r1(tx)}" y="${r1(ty)}" ${st} text-anchor="middle" font-size="11.5" fill="var(--text)">${esc(t)}</text>` : '');
  }
  function kresliKoty(p, r) {
    const b = O.box(p.body), a = naObr(b[0], b[1]), c = naObr(b[2], b[3]), kr = r.chyba ? null : O.kraje(p, pr.materialy, r.G), U = uzky(); let s = '';
    const fx = v => naObr(v, 0)[0], fy = v => naObr(0, v)[1], y1 = a[1] + 22, y2 = a[1] + (U ? 42 : 46), x1 = a[0] - (U ? 12 : 18), x2 = a[0] - (U ? 28 : 44);
    const osa = (q, f) => { const k = q.prvni + q.n * q.t - p.spara; if (q.dorezZac) f(q.od, q.od + q.dorezZac, c1(q.dorezZac)); if (q.n) f(q.prvni, k, `${q.n} ×`); if (q.dorezKon) f(q.po - q.dorezKon, q.po, c1(q.dorezKon)); };
    if (kr) for (const q of kr.xs) osa(q, (m, n, t) => { s += kota(fx(m), y1, fx(n), y1, t); });
    if (kr) { for (const q of kr.ys) osa(q, (m, n, t) => { s += kota(x1, fy(m), x1, fy(n), t, true); }); for (const q of kr.pasy) s += kota(x1, fy(q.y), x1, fy(q.y + q.z.h), c1(q.z.h), true); }
    return s + kota(a[0], y2, c[0], y2, c1(b[2] - b[0])) + kota(x2, a[1], x2, c[1], c1(b[3] - b[1]), true);
  }
  let voditka = [];
  let ram = 0;
  const kresliBrzy = () => { if (!ram) ram = requestAnimationFrame(() => { ram = 0; kresli(); }); };
  function kresli() {
    if (!pr) return; if (pohled.sedi) sedni();
    const p = pl(), r = R(), k = pohled.k, W = sir(), H = vys(), S = skladba(r), F = [];
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    F.push(`<defs><pattern id="srafa" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="scale(${1 / k}) rotate(45)"><rect width="7" height="7" fill="rgba(255,190,60,.16)"/><path d="M0 0V7" stroke="rgba(60,40,0,.34)" stroke-width="1.6"/></pattern></defs>`);
    F.push(`<g transform="matrix(${k} 0 0 ${-k} ${pohled.x} ${pohled.y})">`);
    F.push(`<path d="${cesta([p.body])}" fill="${esc(p.barvaSpary)}"/>`);
    const c = k * mat(p.mat).a < 9 ? '' : ` stroke="rgba(0,0,0,.28)" stroke-width=".7" vector-effect="non-scaling-stroke"`;
    for (const [b, d] of S.barvy) F.push(`<path d="${d}" fill="${esc(b)}" fill-rule="evenodd"${c}/>`);
    if (gui.rezane) { if (S.rez) F.push(`<path d="${S.rez}" fill="url(#srafa)" fill-rule="evenodd"/>`); if (S.uz) F.push(`<path d="${S.uz}" fill="rgba(225,40,30,.5)" fill-rule="evenodd"/>`); }
    if (zvyr) { const Z = r.dlazdice.flatMap(d => (d.cela ? [] : d.kusy.filter(q => q.cislo === zvyr))); F.push(`<path d="${Z.map(q => cesta(q.O)).join('')}" fill="var(--accent)" fill-opacity=".55" stroke="var(--accent)" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`); }
    for (const o of p.otvory) { const v = vyb && vyb.typ === 'otvor' && vyb.id === o.id; F.push(`<path d="${cesta([O.obrysOtvoru(o)])}" fill="var(--bg-deep)" fill-opacity=".93" stroke="${v ? 'var(--accent)' : 'var(--text)'}" stroke-width="${v ? 3 : 1.6}" vector-effect="non-scaling-stroke"/>`); }
    F.push(`<path d="${cesta([p.body])}" fill="none" stroke="var(--text)" stroke-width="2" vector-effect="non-scaling-stroke"/></g>`);
    F.push(kresliCasti(p, r));
    // popisky otvorů
    for (const o of p.otvory) if (o.tvar !== 'kruh') { const t = tr(O.nazevOtvoru(o)), q = naObr(o.x + o.w / 2, o.y + o.h / 2); if (o.w * k > t.length * 6.5 && o.h * k > 18) F.push(`<text x="${r1(q[0])}" y="${r1(q[1] + 4)}" text-anchor="middle" font-size="12" fill="var(--text-muted)">${esc(t)}</text>`); }
    // čísla řezaných kusů
    if (gui.poradi && !r.chyba) { let n = 0; const T = []; for (const j of MI.poradi(pr, pr.aktivni, r, N && N.M && N.M.mista.length === pr.plochy.length ? N.M : null).kroky.flat()) { n++; const d = r.dlazdice[j], q = d.kusy[0], b = O.box(q.O[0]), w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, v = Math.min(13, w / (String(n).length * 0.62 + 0.2), h * 0.9); if (v < 6.5 || n > 1500) continue; const m = q.misto || (q.misto = V.misto(q.O)), s = naObr(m[0], m[1]); T.push(`<text x="${r1(s[0])}" y="${r1(s[1] + v * 0.35)}" font-size="${r1(v)}">${n}</text>`); } F.push(`<g text-anchor="middle" fill="#7a2408" stroke="#fff" stroke-width="2.6" stroke-opacity=".75" paint-order="stroke" font-weight="700">${T.join('')}</g>`); }
    else if (gui.cisla) { let n = 0; const T = []; for (const d of r.dlazdice) if (!d.cela) for (const q of d.kusy) { const b = O.box(q.O[0]), w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, t = String(q.cislo), v = Math.min(13, Math.max(w, h) / (t.length * 0.62 + 0.2), Math.min(w, h) * 0.9); if (v < 7.5 || n > 1500) continue; const a = naObr(b[0], b[3]); if (a[0] > W || a[1] > H || a[0] + w < 0 || a[1] + h < 0) continue; n++; const m = q.misto || (q.misto = V.misto(q.O)), s = naObr(m[0], m[1]), nast = w < t.length * v * 0.6 && h > w; T.push(`<text x="${r1(s[0] + (nast ? v * 0.35 : 0))}" y="${r1(s[1] + (nast ? 0 : v * 0.35))}" font-size="${r1(v)}"${nast ? ` transform="rotate(-90 ${r1(s[0] + v * 0.35)} ${r1(s[1])})"` : ''}>${t}</text>`); } F.push(`<g text-anchor="middle" fill="#111" stroke="#fff" stroke-width="2.6" stroke-opacity=".75" paint-order="stroke" font-weight="600">${T.join('')}</g>`); }
    const b = O.box(p.body);
    if (gui.osy) { const a = naObr((b[0] + b[2]) / 2, b[3]), d = naObr((b[0] + b[2]) / 2, b[1]), e = naObr(b[0], (b[1] + b[3]) / 2), f = naObr(b[2], (b[1] + b[3]) / 2); F.push(`<path d="M${a[0]} ${a[1] - 8}V${d[1] + 8}M${e[0] - 8} ${e[1]}H${f[0] + 8}" stroke="var(--danger)" stroke-width="1.3" stroke-dasharray="14 4 3 4" fill="none"/>`); }
    for (const v of voditka) { const a = naObr(v.x != null ? v.x : 0, v.y != null ? v.y : 0); F.push(`<path d="${v.x != null ? `M${r1(a[0])} 0V${H}` : `M0 ${r1(a[1])}H${W}`}" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="6 4"/>`); }
    if (gui.koty) F.push(kresliKoty(p, r));
    if (nastroj === 'tvar') F.push(uchyty().map(u => `<${u.druh === 'pul' ? `circle r="5" fill="var(--bg-panel)" stroke-width="1.6"` : u.druh === 'bod' ? `circle r="7" fill="${vyb && vyb.typ === 'bod' && vyb.i === u.i ? 'var(--accent)' : 'var(--bg-panel)'}" stroke-width="2.4"` : `circle r="6" fill="var(--accent)" stroke-width="1.6"`} cx="${r1(u.s[0])}" cy="${r1(u.s[1])}" stroke="var(--accent)"/>`).join(''));
    if (r.chyba) F.push(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="14" fill="var(--danger)" stroke="var(--bg-deep)" stroke-width="4" paint-order="stroke">${esc(tr(r.chyba)).slice(0, 90)}</text>`);
    svg.innerHTML = F.join('');
    svg.style.cursor = tah && tah.posun ? 'grabbing' : nastroj === 'vzor' ? 'grab' : nastroj === 'dekor' ? 'copy' : 'default';
    $('ukazatel').innerHTML = r.chyba ? `<span class="spatne">${esc(r.chyba)}</span>` : `<span>${tr('celých')} ${r.celych}</span><span>${tr('řezaných')} ${r.rezanych}</span>` + (r.nejmensi != null ? `<span class="${r.uzkych ? 'spatne' : ''}">${tr('nejužší dořez')} ${c1(r.nejmensi)} mm</span>` : '') + (r.uzkych ? `<span class="spatne">${tr('úzkých')} ${r.uzkych}</span>` : '');
    $('rada').textContent = tr({ vzor: 'Tažením posouváte vzor', tvar: 'Tahejte rohy, otvory a jejich úchyty, kolečko uprostřed hrany přidá roh', dekor: 'Klepnutím vyměníte dlaždici, se Shiftem celou řadu' }[nastroj]);
  }
  /** Pásy, zóny, dilatační spáry, lišty a zakládací linka přes plán. */
  function kresliCasti(p, r) {
    if (r.chyba) return ''; const F = [], bod = q => { const a = naObr(q[0], q[1]); return r1(a[0]) + ' ' + r1(a[1]); }, cara = R => 'M' + R.map(bod).join('L') + 'Z';
    for (const c of V.obrysyCasti(p, pr.materialy, r)) { const v = vyb && vyb.id === (c.dil || c.z).id && (vyb.typ === 'pas' || vyb.typ === 'dil'); if (c.dil) F.push(`<path d="${cara(c.R)}" fill="#59636a" stroke="${v ? 'var(--accent)' : '#59636a'}" stroke-width="${v ? 4 : 1.5}"/>`); else if (v || nastroj === 'tvar') F.push(`<path d="${cara(c.R)}" fill="none" stroke="${v ? 'var(--accent)' : '#8e44ad'}" stroke-width="${v ? 3 : 1.6}" stroke-dasharray="${v ? '' : '6 4'}"/>`); }
    if (gui.listy && N && N.listy) for (const l of N.listy.useky) if (l.i === pr.aktivni) F.push(`<path d="M${bod(l.a)}L${bod(l.b)}" stroke="#f39c12" stroke-width="3.4" stroke-linecap="round"/>`);
    const L = gui.linka && MI.linka(p, pr.materialy, r); if (L && !L.cela) { const b = O.box(p.body), a = naObr(b[0], L.y), d = naObr(b[2], L.y); F.push(`<path d="M${r1(a[0] - 6)} ${r1(a[1])}H${r1(d[0] + 6)}" stroke="var(--danger)" stroke-width="1.6" stroke-dasharray="12 4 3 4"/><text x="${r1(d[0] + 8)}" y="${r1(a[1] + 4)}" font-size="11.5" fill="var(--danger)">${esc(c1(L.z))}</text>`); }
    return F.join('');
  }
  function uchyty() {
    const p = pl(), V = [], n = p.body.length;
    p.body.forEach((q, i) => { const d = p.body[(i + 1) % n], a = naObr(q[0], q[1]), b = naObr(d[0], d[1]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 60) V.push({ druh: 'pul', i, s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); });
    p.body.forEach((q, i) => V.push({ druh: 'bod', i, s: naObr(q[0], q[1]) }));
    const o = vyb && (vyb.typ === 'otvor' || vyb.typ === 'pas') && prvek(vyb.id);
    if (o && o.druh !== 'pas') { if (o.tvar === 'kruh') V.push({ druh: 'r', o, s: naObr(o.x + o.r, o.y) }); else for (const [h, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) V.push({ druh: 'roh', o, h, v, s: naObr(o.x + h * o.w, o.y + v * o.h) }); }
    return V;
  }

  /* ---------- myš, prst, pero ---------- */
  let tah = null; const prsty = new Map();
  const misto = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const otvorV = w => { const p = pl(), tol = 6 / pohled.k; for (let i = p.otvory.length - 1; i >= 0; i--) { const o = p.otvory[i]; if (o.tvar === 'kruh' ? Math.hypot(w[0] - o.x, w[1] - o.y) < Math.max(o.r, 12 / pohled.k) : w[0] > o.x - tol && w[0] < o.x + o.w + tol && w[1] > o.y - tol && w[1] < o.y + o.h + tol) return o; } return null; };
  const prvek = id => { const p = pl(); return p.otvory.find(x => x.id === id) || p.pasy.find(x => x.id === id) || p.dilatace.find(x => x.id === id); };
  /** Pás, zóna nebo dilatační spára pod kurzorem. */
  function castV(w) {
    const p = pl(), tol = 7 / pohled.k, C = R().chyba ? [] : V.obrysyCasti(p, pr.materialy, R()), v = (c, t) => { const b = O.box(c.R); return w[0] > b[0] - t && w[0] < b[2] + t && w[1] > b[1] - t && w[1] < b[3] + t; };
    const d = C.find(c => c.dil && v(c, tol)) || C.slice().reverse().find(c => c.z && c.z.druh === 'zona' && v(c, 0)) || C.find(c => c.z && v(c, 0)); return d && (d.dil || d.z);
  }
  svg.addEventListener('pointerdown', e => {
    const m = misto(e); prsty.set(e.pointerId, m); try { svg.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } zavriNabidky(); svg.focus({ preventScroll: true });
    if (prsty.size === 2) { if (tah && tah.zmena) { const h = JSON.parse(hist[hpos]); pr = h; prepocti(); } const [a, b] = [...prsty.values()]; tah = { stip: true, d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; voditka = []; return; }
    if (e.button === 1 || e.button === 2) { tah = { ruka: true, m }; e.preventDefault(); return; }
    const w = zObr(m[0], m[1]), p = pl(); tah = { m, w, klik: true };
    if (nastroj === 'tvar') {
      const dos = e.pointerType === 'touch' ? 22 : 11, U = uchyty().reverse().find(u => Math.hypot(u.s[0] - m[0], u.s[1] - m[1]) < dos);
      if (U) { tah.u = U; if (U.druh === 'bod') vyb = { typ: 'bod', i: U.i }; } else { const o = otvorV(w); const c = o ? null : castV(w); if (o) { vyb = { typ: 'otvor', id: o.id }; tah.o = o; tah.o0 = [o.x, o.y]; } else if (c) { vyb = { typ: c.osa ? 'dil' : 'pas', id: c.id }; tah.o = c; tah.o0 = c.osa ? [c.v, c.v] : [c.x || 0, c.y]; } else { vyb = null; tah.ruka = true; } }
      kresli(); vypisOtvory();
    } else if (nastroj === 'dekor') { tah.dekor = true; tah.klik = false; obarvi(w, e.shiftKey); } else { tah.posun = true; tah.o0 = [p.ox, p.oy]; tah.chyt = null; }
  });
  /** Polohy vzoru, ke kterým se tažení přichytí: celá dlaždice od kraje, střed, hrany otvorů. */
  function chyty() {
    const p = pl(), r = O.roztece(p, pr.materialy), b = O.oblast(p).box, sik = O.mod(p.uhel || 0, 90) > 0.01, X = [], Y = [], sx = (b[0] + b[2]) / 2, sy = (b[1] + b[3]) / 2;
    if (!sik) {
      for (const [k, v] of [['vlevo', b[0]], ['spara', sx], ['dlazdice', sx], ['vpravo', b[2]]]) X.push([O.zarovnej(p, pr.materialy, { x: k }).ox, v]);
      for (const [k, v] of [['dole', b[1]], ['spara', sy], ['dlazdice', sy], ['nahore', b[3]]]) Y.push([O.zarovnej(p, pr.materialy, { y: k }).oy, v]);
      if (O.mod(p.uhel || 0, 180) < 0.01) for (const o of p.otvory) if (o.tvar !== 'kruh') { X.push([o.x + o.w, o.x + o.w], [o.x + p.spara, o.x]); Y.push([o.y + o.h, o.y + o.h], [o.y + p.spara, o.y]); }
    }
    const sv = Math.abs(O.mod(p.uhel || 0, 180) - 90) < 0.01;
    return { X, Y, tx: sv ? r.osaY : r.osaX, ty: sv ? r.osaX : r.osaY };
  }
  const krok = (v, e) => (e.altKey ? Math.round(v) : Math.round(v / 10) * 10);
  svg.addEventListener('pointermove', e => {
    if (!prsty.has(e.pointerId)) return; const m = misto(e), pred = prsty.get(e.pointerId); prsty.set(e.pointerId, m); if (!tah) return;
    if (tah.stip) { if (prsty.size < 2) return; const [a, b] = [...prsty.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pohled.x += s[0] - tah.s[0]; pohled.y += s[1] - tah.s[1]; pohled.sedi = false; if (tah.d > 5) { const k = O.cl(pohled.k * d / tah.d, 0.005, 6), g = k / pohled.k; pohled.x = s[0] - (s[0] - pohled.x) * g; pohled.y = s[1] - (s[1] - pohled.y) * g; pohled.k = k; } tah.d = d; tah.s = s; kresliBrzy(); return; }
    if (tah.klik && Math.hypot(m[0] - tah.m[0], m[1] - tah.m[1]) < 4) return; tah.klik = false;
    if (tah.ruka) { pohled.x += m[0] - pred[0]; pohled.y += m[1] - pred[1]; pohled.sedi = false; kresliBrzy(); return; }
    const w = zObr(m[0], m[1]), p = pl(), dx = w[0] - tah.w[0], dy = w[1] - tah.w[1];
    if (tah.dekor) { obarvi(w, e.shiftKey, true); return; }
    pohled.sedi = false; tah.zmena = true; voditka = [];
    if (tah.posun) {
      let x = tah.o0[0] + dx, y = tah.o0[1] + dy; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) y = tah.o0[1]; else x = tah.o0[0]; }
      if (gui.magnet && !e.altKey) { const C = tah.chyt || (tah.chyt = chyty()), tol = 7 / pohled.k, naj = (S, t, v) => { let n = null, nd = tol; for (const [q, g] of S) { let d = O.mod(q - v, t); if (d > t / 2) d -= t; if (Math.abs(d) < nd) { nd = Math.abs(d); n = [v + d, g]; } } return n; }; const a = naj(C.X, C.tx, x), b = naj(C.Y, C.ty, y); if (a) { x = a[0]; voditka.push({ x: a[1] }); } if (b) { y = b[0]; voditka.push({ y: b[1] }); } }
      p.ox = r1(x); p.oy = r1(y);
    } else if (tah.u) {
      const u = tah.u, q = [krok(w[0], e), krok(w[1], e)];
      if (u.druh === 'pul') { p.body.splice(u.i + 1, 0, q); tah.u = { druh: 'bod', i: u.i + 1 }; vyb = { typ: 'bod', i: u.i + 1 }; } else if (u.druh === 'bod') {
        const tol = 7 / pohled.k; p.body.forEach((z, i) => { if (i === u.i) return; if (Math.abs(z[0] - w[0]) < tol) { q[0] = z[0]; voditka.push({ x: z[0] }); } if (Math.abs(z[1] - w[1]) < tol) { q[1] = z[1]; voditka.push({ y: z[1] }); } }); p.body[u.i] = q;
      } else { const o = prvek(u.o.id); if (u.druh === 'r') o.r = Math.max(2, e.altKey ? Math.round(w[0] - o.x) : Math.round((w[0] - o.x) * 2) / 2); else { const x2 = o.x + o.w, y2 = o.y + o.h; if (u.h) o.w = Math.max(10, q[0] - o.x); else { const x = Math.min(q[0], x2 - 10); o.x = x; o.w = x2 - x; } if (u.v) o.h = Math.max(10, q[1] - o.y); else { const y = Math.min(q[1], y2 - 10); o.y = y; o.h = y2 - y; } } }
    } else if (tah.o) { const o = prvek(tah.o.id); if (o.osa) o.v = krok(tah.o0[0] + (o.osa === 'x' ? dx : dy), e); else { if (o.druh !== 'pas') o.x = krok(tah.o0[0] + dx, e); o.y = krok(tah.o0[1] + dy, e); } }
    if (!ram) ram = requestAnimationFrame(() => { ram = 0; prepocti(true); kresli(); });
  });
  function konec(e) {
    prsty.delete(e.pointerId); if (!tah) return; const t = tah; if (t.stip) { if (!prsty.size) tah = null; return; } tah = null; voditka = [];
    if (t.klik && t.posun) { const o = otvorV(t.w); if (o) { vyb = { typ: 'otvor', id: o.id }; vypisOtvory(); kresli(); return; } const k = kusV(t.w); zvyr = k && k.cislo && k.cislo !== zvyr ? k.cislo : null; if (zvyr) ukazKus(zvyr); kresli(); vyznacKartu(); return; }
    if (t.zmena && vyb && vyb.typ === 'pas') { // zóna a pás zůstanou, kam se přitáhly na spáry
      const p = pl(), q = prvek(vyb.id); if (q && q.naSpare !== false) { if (q.druh === 'zona') { const b = O.zonaBox(p, pr.materialy, q); Object.assign(q, { x: r1(b[0]), y: r1(b[1]), w: r1(b[2] - b[0]), h: r1(b[3] - b[1]) }); } else { const k = O.zlomy(p, pr.materialy).y.find(x => x.z === q); if (k) q.y = r1(k.y); } }
    }
    if (t.zmena || t.dekorZmena) hotovo(); else kresli();
  }
  svg.addEventListener('pointerup', konec); svg.addEventListener('pointercancel', konec); svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('wheel', e => { e.preventDefault(); const m = misto(e); priblizit(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), m[0], m[1]); }, { passive: false });
  const dlazV = w => R().dlazdice.find(d => w[0] >= d.box[0] && w[0] <= d.box[2] && w[1] >= d.box[1] && w[1] <= d.box[3] && O.uvnitr(w, d.O));
  const kusV = w => { const d = dlazV(w); return d && !d.cela ? d.kusy.find(k => O.uvnitr(w, k.O[0])) : null; };
  let dekorMat = null;
  function obarvi(w, radu, tahem) {
    const d = dlazV(w); if (!d) return; const p = pl(), D = p.dekor; if (tahem && tah.posl === d.klic) return;
    const zak = [mat(p.mat).id, mat(p.mat2 || p.mat).id];
    if (!tahem) tah.maz = D[d.klic] === dekorMat; tah.posl = d.klic; tah.dekorZmena = true;
    const cil = radu ? R().dlazdice.filter(x => { const a = x.klic.split(':'), b = d.klic.split(':'); return a.length === b.length && a.slice(0, -2).join() === b.slice(0, -2).join() && a[a.length - 1] === b[b.length - 1]; }) : [d];
    for (const x of cil) if (tah.maz || (zak.includes(dekorMat) && !O.VZORY[p.vzor].dva && !x.klic.includes('|'))) delete D[x.klic]; else D[x.klic] = dekorMat;
    prepocti(true); kresli();
  }

  /* ---------- vykreslení panelů ---------- */
  function vse() { kresli(); vypisPlochy(); napln(); vypisOtvory(); vypisKontrolu(); vypisRezy(); vypisTlacitka(); if (N) { clearTimeout(casN); casN = setTimeout(nakup, 60); } else nakup(); }
  function vypisPlochy() {
    $('plochy').innerHTML = pr.plochy.map((p, i) => { const r = RR[i], v = r.chyba || r.uzkych; return `<button class="cip" role="tab" data-i="${i}" aria-selected="${i === pr.aktivni}"><span data-i18n="ne">${pr.plochy.length > 1 ? O.pismeno(i) + ' · ' : ''}${esc(p.nazev)}</span>${v ? `<span class="var" title="${r.chyba ? 'Plocha se nedá rozkreslit' : 'Jsou tu úzké dořezy'}">⚠</span>` : ''}</button>`; }).join('') + '<button class="cip" data-pridat title="Přidat plochu" aria-label="Přidat plochu">+</button>';
    const a = $('plochy').querySelector('[aria-selected="true"]'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('plochy').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.pridat != null) return prikaz(pl().typ === 'podlaha' ? 'plPodlaha' : 'plStena'); prepni(+b.dataset.i); });
  function prepni(i) { if (i < 0 || i >= pr.plochy.length || i === pr.aktivni) return; pr.aktivni = i; vyb = null; zvyr = null; pohled.sedi = true; hist[hpos] = JSON.stringify(pr); uloz(true); vse(); }
  const nast = (id, v) => { const el = $(id); if (document.activeElement === el && el.type === 'number' && +el.value === v) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v; };
  function napln() {
    const p = pl(), m = mat(p.mat), hex = jeHex(), dva = jeDva(), b = O.box(p.body);
    const vol = pr.materialy.map(x => `<option value="${esc(x.id)}">${esc(x.nazev)}</option>`).join(''); $('fMat').innerHTML = vol; $('fMat2').innerHTML = vol; nast('fMat', m.id); nast('fMat2', mat(p.mat2 || p.mat).id);
    $('obMat2').hidden = !dva; $('tlMatSmazat').disabled = pr.materialy.length < 2;
    nast('mNazev', m.nazev); nast('mA', m.a); nast('mB', m.b); nast('mTl', m.tl); nast('mBal', m.ksBal); nast('mCena', m.cenaM2); nast('mBarva', m.barva); nast('mSmer', m.smer);
    const f = hex ? 'hex' : O.FORMATY.some(q => (q[0] === m.a && q[1] === m.b) || (q[1] === m.a && q[0] === m.b)) ? [m.a, m.b].sort((x, y) => x - y).join('x') : ''; nast('mFormat', f);
    $('obB').hidden = hex; $('popA').textContent = hex ? 'Přes strany mm' : 'Šířka mm';
    nast('fVzor', hex ? 'sestihran' : p.vzor === 'sestihran' ? 'strih' : p.vzor); $('fVzor').disabled = hex;
    const vz = hex ? 'sestihran' : p.vzor; $('obPosun').hidden = !['vazba', 'nahodna', 'rady'].includes(vz); $('popPosun').textContent = vz === 'nahodna' ? 'Spáry sousedních řad aspoň o % od sebe' : 'Posun řad v %'; $('obStridat').hidden = vz !== 'vazba'; $('obSeed').hidden = vz !== 'nahodna'; $('poznVzor').hidden = hex || !['stromecek', 'stromecek2', 'kosik'].includes(vz) || Math.abs(m.a - m.b) > 0.5; $('obRady').hidden = vz !== 'rady'; $('obOtocit').hidden = hex || ['stromecek', 'stromecek2', 'kosik'].includes(vz);
    nast('fPosun', Math.round(p.posun * 100) / 100); nast('fPosunRychle', ['50', '33.3333', '25', '20'].find(q => Math.abs(q - p.posun) < 0.1) || ''); nast('fStridat', p.stridat); nast('fN1', p.n1); nast('fN2', p.n2); nast('fUhel', p.uhel); nast('fUhelRychle', [0, 45, 90].includes(p.uhel) ? String(p.uhel) : ''); nast('fOtocit', p.otocit); nast('fSpara', p.spara); nast('fOkraj', p.okraj); nast('fBarvaSpary', p.barvaSpary); nast('fMez', p.mez); nast('fOx', r1(p.ox)); nast('fOy', r1(p.oy));
    nast('fNazev', p.nazev); nast('fTyp', p.typ); nast('fW', r1(b[2] - b[0])); nast('fH', r1(b[3] - b[1])); $('popH').textContent = p.typ === 'podlaha' ? 'Hloubka mm' : 'Výška mm'; $('obTopeni').hidden = p.typ !== 'podlaha'; nast('fTopeni', p.topeni);
    $('body').innerHTML = p.body.map((q, i) => `<span>${i + 1}</span><input type="number" step="1" data-b="${i}" data-o="0" value="${r1(q[0])}" aria-label="Bod ${i + 1}, vodorovně"><input type="number" step="1" data-b="${i}" data-o="1" value="${r1(q[1])}" aria-label="Bod ${i + 1}, svisle"><button class="x" data-smaz="${i}" ${p.body.length < 4 ? 'disabled' : ''} title="Smazat bod" aria-label="Smazat bod">✕</button>`).join('');
    const n = pr.nakup; nast('nOdrezky', n.odrezky); nast('nVolne', n.volne); $('nVolne').disabled = !n.odrezky; nast('nRez', n.rez); nast('nRezerva', n.rezerva); nast('nZub', n.zub); nast('nLep', n.lepidloKg); nast('nLepBal', n.lepidloBal); nast('nLepCena', n.lepidloCena); nast('nSpBal', n.sparaBal); nast('nSpCena', n.sparaCena); nast('nRezMat', n.rezMat);
    if (!pr.materialy.some(x => x.id === dekorMat)) dekorMat = (pr.materialy.find(x => x.id !== p.mat && Math.abs(x.a - m.a) < 1 && Math.abs(x.b - m.b) < 1) || pr.materialy.find(x => x.id !== p.mat) || m).id;
    document.title = '🟦 ' + pr.nazev + ' – ' + tr('Kladečský plán');
  }
  function vypisOtvory() {
    for (const f of haky.kresli) f();
    const p = pl(), o = vyb && vyb.typ === 'otvor' && p.otvory.find(x => x.id === vyb.id);
    $('otvory').innerHTML = p.otvory.length ? p.otvory.map(x => `<div class="otv${x === o ? ' vybrany' : ''}"><button class="jm" data-ot="${esc(x.id)}"><span${x.nazev ? ' data-i18n="ne"' : ''}>${esc(O.nazevOtvoru(x))}</span> · <span data-i18n="ne">${x.tvar === 'kruh' ? 'Ø ' + c1(2 * x.r) : c1(x.w) + ' × ' + c1(x.h)}</span></button><button class="x" data-otk="${esc(x.id)}" title="Zkopírovat vedle" aria-label="Zkopírovat vedle">⧉</button><button class="x" data-otx="${esc(x.id)}" title="Smazat otvor" aria-label="Smazat otvor">✕</button></div>`).join('') : '<p class="pozn">Zatím žádné. Přidáte je tlačítkem 🔳 Prvek nahoře.</p>';
    $('otvorDetail').hidden = !o; if (!o) return;
    const k = o.tvar === 'kruh'; nast('oNazev', o.nazev || ''); $('oNazev').placeholder = tr(O.nazevOtvoru(Object.assign({}, o, { nazev: '' }))); nast('oX', r1(o.x)); nast('oY', r1(o.y)); $('popOX').textContent = k ? 'Střed zleva mm' : 'Zleva mm'; $('popOY').textContent = k ? 'Střed odspodu mm' : 'Odspodu mm'; $('obWH').hidden = k; $('obR').hidden = !k; if (k) nast('oD', r1(o.r * 2)); else { nast('oW', r1(o.w)); nast('oH', r1(o.h)); }
  }
  $('otvory').addEventListener('click', e => {
    const b = e.target.closest('button'), p = pl(); if (!b) return;
    if (b.dataset.ot) { vyb = vyb && vyb.id === b.dataset.ot ? null : { typ: 'otvor', id: b.dataset.ot }; vypisOtvory(); kresli(); } else if (b.dataset.otx) { p.otvory = p.otvory.filter(o => o.id !== b.dataset.otx); vyb = null; hotovo(); } else if (b.dataset.otk) { const o = O.kopie(p.otvory.find(x => x.id === b.dataset.otk)); o.id = O.noveId('o'); o.x += o.tvar === 'kruh' ? 71 : o.w + 100; p.otvory.push(o); vyb = { typ: 'otvor', id: o.id }; hotovo(); }
  });
  $('body').addEventListener('change', e => { const i = e.target.dataset.b; if (i == null || !isFinite(parseFloat(e.target.value))) return; pl().body[i][+e.target.dataset.o] = O.cl(parseFloat(e.target.value), -50000, 50000); pohled.sedi = true; hotovo(); });
  $('body').addEventListener('click', e => { const b = e.target.closest('[data-smaz]'); if (b && pl().body.length > 3) { pl().body.splice(+b.dataset.smaz, 1); vyb = null; hotovo(); } });

  function vypisSouhrn() {
    const p = pl(), r = R(), vice = pr.plochy.length > 1;
    if (r.chyba) { $('zSouhrn').innerHTML = `<div class="nalez chyba"><span>${esc(r.chyba)}</span></div>`; return; }
    const K = (b, s, z) => `<div class="${z ? 'spatne' : ''}"><b data-i18n="ne">${b}</b><span>${s}</span></div>`, n = N && N.radky;
    let h = `<h3 class="nad" style="margin-top:0">${vice ? 'Tato plocha' : 'Plocha'}</h3><div class="kpi">` + K(cis(r.G.cista / 1e6, 2) + ' m²', 'k obložení') + K(cis(r.G.hruba / 1e6, 2) + ' m²', 'i s otvory') + K(r.celych, 'celých dlaždic') + K(r.rezanych, 'řezaných dlaždic') + K(r.nejmensi == null ? '–' : c1(r.nejmensi) + ' mm', 'nejužší dořez', r.uzkych) + K(r.uzkych, 'úzkých dořezů', r.uzkych) + '</div>';
    const kr = O.kraje(p, pr.materialy, r.G), dolni = !jeHex() && (p.vzor === 'vazba' || p.vzor === 'rady'); if (kr) { const f = v => (v ? c1(v) + ' mm' : tr('celá')); h += '<h3 class="nad">Kraje</h3><table>' + (kr.x ? `<tr><td>${dolni ? 'Vlevo / vpravo v dolní řadě' : 'Vlevo / vpravo'}</td><td data-i18n="ne">${f(kr.x.dorezZac)} / ${f(kr.x.dorezKon)}</td></tr>` : '') + (kr.y ? `<tr><td>Dole / nahoře</td><td data-i18n="ne">${f(kr.y.dorezZac)} / ${f(kr.y.dorezKon)}</td></tr>` : '') + '</table>'; }
    if (n) {
      h += `<h3 class="nad">${vice ? 'Celý projekt' : 'Nákup'}</h3><table><tr><th>Dlaždice</th><th>potřeba</th><th>koupit</th></tr>` + n.map(x => `<tr><td data-i18n="ne">${esc(x.m.nazev)}</td><td>${x.kusu}</td><td>${x.baleni == null ? x.nakoupit + ' ks' : `${x.nakoupit} ks (${x.baleni} bal.)`}</td></tr>`).join('') + `<tr><td>Lepidlo</td><td data-i18n="ne">${cis(N.lepidlo, 1)} kg</td><td>${N.pytle} × ${c1(N.N.lepidloBal)} kg</td></tr><tr><td>Spárovací hmota</td><td data-i18n="ne">${cis(N.spara, 1)} kg</td><td>${N.sparaBal} × ${c1(N.N.sparaBal)} kg</td></tr>` + (N.sokl.delka ? `<tr><td>Sokl</td><td data-i18n="ne">${cis(N.sokl.delka / 1000, 1)} m</td><td><span data-i18n="ne">${N.sokl.polozky.length}</span> kusů</td></tr>` : '') + (N.listy.kusu ? `<tr><td>Lišty</td><td data-i18n="ne">${cis(N.listy.delka / 1000, 1)} m</td><td data-i18n="ne">${N.listy.kusu} × ${cis(N.N.lista / 1000, 2)} m</td></tr>` : '') + (N.hydro.kg ? `<tr><td>Hydroizolace</td><td data-i18n="ne">${cis(N.hydro.kg, 1)} kg</td><td data-i18n="ne">${N.hydro.baleni} × ${c1(N.N.hydroBal)} kg</td></tr>` : '') + (N.cena ? `<tr class="souc"><td>Materiál celkem</td><td></td><td data-i18n="ne">${cis(N.cena, 0)}&nbsp;${tr('Kč')}</td></tr>` : '') + '</table>';
      const us = n.reduce((s, x) => s + x.bezOdrezku - x.kusu, 0); if (N.spolecnych) h += `<p class="pozn">Z jedné dlaždice pro víc ploch: ${N.spolecnych} ks.${N.zParu ? ` Přes roh nebo z podlahy na stěnu z jednoho kusu: ${N.zParu}.` : ''}</p>`; if (us > 0) h += `<p class="pozn">Odřezky ušetří ${us} dlaždic. Do koše zbude asi ${Math.round(100 * n.reduce((s, x) => s + x.odpad * x.kusu * x.S0, 0) / n.reduce((s, x) => s + x.kusu * x.S0, 0))} % plochy.</p>`;
    }
    $('zSouhrn').innerHTML = h;
  }
  function vypisNakup() {
    if (!N) return; const kc = v => (v ? cis(v, 0) + '\u00a0' + tr('Kč') : '–');
    $('nakupTab').innerHTML = `<table><tr><th>Dlaždice</th><th>celé</th><th>na řezy</th><th>koupit</th><th>cena</th></tr>` + N.radky.map(x => `<tr><td data-i18n="ne">${esc(x.m.nazev)}</td><td>${x.celych}</td><td>${x.zRezani}</td><td>${x.nakoupit} ks<br><small data-i18n="ne">${x.baleni == null ? '' : x.baleni + ' × ' + x.m.ksBal + ', '}${cis(x.m2, 2)} m²</small></td><td data-i18n="ne">${kc(x.cena)}</td></tr>`).join('') + `<tr><td>Lepidlo</td><td colspan="2" data-i18n="ne">${cis(N.lepidlo, 1)} kg</td><td data-i18n="ne">${N.pytle} × ${c1(N.N.lepidloBal)} kg</td><td data-i18n="ne">${kc(N.cenaLepidla)}</td></tr><tr><td>Spárovací hmota</td><td colspan="2" data-i18n="ne">${cis(N.spara, 1)} kg</td><td data-i18n="ne">${N.sparaBal} × ${c1(N.N.sparaBal)} kg</td><td data-i18n="ne">${kc(N.cenaSpary)}</td></tr><tr><td>Tmel po obvodu</td><td colspan="2" data-i18n="ne">${cis(N.silikon, 1)} m</td><td></td><td></td></tr>` + (N.listy.kusu ? `<tr><td>Lišty</td><td colspan="2" data-i18n="ne">${cis(N.listy.delka / 1000, 1)} m</td><td data-i18n="ne">${N.listy.kusu} × ${cis(N.N.lista / 1000, 2)} m</td><td data-i18n="ne">${kc(N.listy.cena)}</td></tr>` : '') + (N.hydro.kg ? `<tr><td>Hydroizolace</td><td colspan="2" data-i18n="ne">${cis(N.hydro.kg, 1)} kg</td><td data-i18n="ne">${N.hydro.baleni} × ${c1(N.N.hydroBal)} kg</td><td data-i18n="ne">${kc(N.hydro.baleni * N.N.hydroCena)}</td></tr>` : '') + (N.hydro.kg && N.hydro.paska > 0.05 ? `<tr><td>Páska do koutů</td><td colspan="2" data-i18n="ne">${cis(N.hydro.paska, 1)} m</td><td data-i18n="ne">${N.hydro.roli} × ${c1(N.N.paskaBal)} m</td><td data-i18n="ne">${kc(N.hydro.roli * N.N.paskaCena)}</td></tr>` : '') + (N.hydro.kg && N.hydro.manzet + N.hydro.vpusti ? `<tr><td>Těsnicí manžety</td><td colspan="2"></td><td data-i18n="ne">${N.hydro.manzet + N.hydro.vpusti} ×</td><td data-i18n="ne">${kc((N.hydro.manzet + N.hydro.vpusti) * N.N.manzetaCena)}</td></tr>` : '') + `<tr class="souc"><td>Celkem</td><td></td><td></td><td></td><td data-i18n="ne">${kc(N.cena)}</td></tr></table>` + (pr.plochy.length > 1 ? '<p class="pozn">Počítá se za všechny plochy projektu dohromady.</p>' : '');
  }
  function vypisRezy() {
    if (gui.zal !== 'rezy') return; const r = R();
    $('zRezy').innerHTML = r.typy.length ? `<p class="pozn" style="margin:0 0 8px">${r.typy.length} druhů kusů. Klepnutím se kus ukáže v plánu.</p><div class="karty">` + r.typy.slice(0, 240).map(t => { const a = { w: 46, h: 34, prvky: V.kartaKusu(t, 0, 0, 46, 34, { okraj: 6.5, vel: 2.9 }) }; return `<button class="karta" data-c="${t.cislo}" aria-pressed="${zvyr === t.cislo}" data-i18n="ne"><span class="hl"><b>${t.cislo}</b><span>${t.pocet} ×</span></span><svg viewBox="0 0 46 34" font-family="Liberation Sans, Arial, sans-serif">${P.vnitrekSvg(a)}</svg></button>`; }).join('') + '</div>' : '<p class="pozn">Na této ploše se nic neřeže.</p>';
  }
  $('zRezy').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; zvyr = zvyr === +b.dataset.c ? null : +b.dataset.c; vyznacKartu(); kresli(); });
  const vyznacKartu = () => $('zRezy').querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.c === zvyr)));
  function ukazKus(c) { if (innerWidth <= 1000) return; zalozka('rezy'); const b = $('zRezy').querySelector(`[data-c="${c}"]`); if (b) b.scrollIntoView({ block: 'nearest' }); }
  function vypisKontrolu() {
    const ik = { chyba: '⛔', var: '⚠️', tip: '💡', ok: '✅' }; let n = 0; const vice = pr.plochy.length > 1;
    const nal = K => K.map(q => `<div class="nalez ${q.u}"><span aria-hidden="true">${ik[q.u]}</span><span>${esc(q.text)}</span></div>`).join(''), C = MI.kontrola(pr, RR); n += C.filter(q => q.u === 'var').length;
    $('zKontrola').innerHTML = (C.length ? '<h3 class="nad" style="margin-top:0">Celá místnost</h3>' + nal(C) : '') + pr.plochy.map((p, i) => { const K = O.kontrola(p, pr.materialy, RR[i]); n += K.filter(q => q.u === 'var' || q.u === 'chyba').length; return (vice ? `<h3 class="nad" data-i18n="ne">${O.pismeno(i)} · ${esc(p.nazev)}</h3>` : '') + nal(K) + (K.some(q => /dilata/i.test(q.text) && !/obvod/.test(q.text)) ? `<div class="tlacitka" style="margin:0 0 10px"><button class="tl" data-dilnavrh="${i}">Navrhnout dilatační spáry</button></div>` : ''); }).join('');
    $('zalozky').querySelector('[data-zal="kontrola"]').innerHTML = 'Kontrola' + (n ? ` <span style="color:var(--warn)">${n}</span>` : '');
  }
  function zalozka(z) { gui.zal = z; pis(KGUI, gui); $('zalozky').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.zal === z))); for (const [k, id] of [['souhrn', 'zSouhrn'], ['rezy', 'zRezy'], ['nakup', 'zNakup'], ['postup', 'zPostup'], ['kontrola', 'zKontrola']]) $(id).hidden = k !== z; vypisRezy(); for (const f of haky.vse) f(); }
  $('zalozky').addEventListener('click', e => { const b = e.target.closest('[data-zal]'); if (b) zalozka(b.dataset.zal); });
  function vypisTlacitka() {
    $('tlZpet').disabled = hpos <= 0; $('tlZnovu').disabled = hpos >= hist.length - 1;
    document.querySelectorAll('[data-nastroj]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nastroj === nastroj)));
    for (const [k, v] of [['z-cisla', 'cisla'], ['z-rezane', 'rezane'], ['z-koty', 'koty'], ['z-osy', 'osy'], ['z-linka', 'linka'], ['z-listy', 'listy'], ['z-poradi', 'poradi'], ['magnet', 'magnet']]) document.querySelectorAll(`[data-prikaz="${k}"]`).forEach(b => b.setAttribute('aria-pressed', String(!!gui[v])));
  }
  async function zvolNastroj(n) {
    if (n === 'dekor' && nastroj === 'dekor' && pr.materialy.length > 1) return nabidkaDekoru();
    nastroj = n; vypisTlacitka(); kresli();
    if (n === 'dekor') { if (pr.materialy.length < 2) { pridejMaterial(true); Dialog.info('Přidali jsme druhou dlaždici stejného rozměru. Barvu a název změníte vlevo.'); } nabidkaDekoru(); }
  }
  function nabidkaDekoru() {
    let n = $('nabDekor'); if (!n) { n = document.createElement('div'); n.id = 'nabDekor'; n.className = 'nabidka'; document.body.appendChild(n); }
    n.innerHTML = '<div class="titulek">Kreslit dlaždicí</div>' + pr.materialy.map(m => `<button class="tl prep" data-dekor="${esc(m.id)}" aria-pressed="${m.id === dekorMat}"><i style="width:16px;height:16px;border-radius:3px;border:1px solid var(--border-strong);background:${esc(m.barva)}"></i><span data-i18n="ne">${esc(m.nazev)}</span></button>`).join('') + '<hr><button class="tl" data-dekor="">Zrušit dekor na této ploše</button>';
    otevriNabidku(n, document.querySelector('[data-nastroj="dekor"]'));
  }

  /* ---------- pole formulářů ---------- */
  const cislo = el => { const v = parseFloat(el.value); if (!isFinite(v)) return null; const a = parseFloat(el.min), b = parseFloat(el.max); return O.cl(v, isFinite(a) ? a : -1e6, isFinite(b) ? b : 1e6); };
  const naZmenu = (id, f) => $(id).addEventListener('change', e => { const el = e.target; let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? cislo(el) : el.value; if (el.type === 'number' && v == null && id !== 'nRezerva') { napln(); return; } f(v); hotovo(); });
  naZmenu('fMat', v => { pl().mat = v; pl().dekor = {}; if (pl().mat2 === v) pl().mat2 = null; }); naZmenu('fMat2', v => { pl().mat2 = v; });
  for (const [id, k] of [['mNazev', 'nazev'], ['mA', 'a'], ['mB', 'b'], ['mTl', 'tl'], ['mBal', 'ksBal'], ['mCena', 'cenaM2'], ['mBarva', 'barva'], ['mSmer', 'smer']]) naZmenu(id, v => { mat(pl().mat)[k] = k === 'ksBal' ? Math.round(v) : v; });
  $('mFormat').innerHTML = '<option value="">vlastní rozměr</option>' + O.FORMATY.map(f => `<option value="${f[0]}x${f[1]}" data-tl="${f[2]}">${c1(f[0] / 10)} × ${c1(f[1] / 10)} cm</option>`).join('') + '<option value="hex">šestihran</option>';
  naZmenu('mFormat', v => { const m = mat(pl().mat); if (!v) return; if (v === 'hex') { m.tvar = 'sestihran'; if (m.a > 400) m.a = 200; } else { const [a, b] = v.split('x').map(Number), lez = m.tvar !== 'sestihran' && m.a > m.b; m.tvar = 'obdelnik'; m.a = lez ? Math.max(a, b) : a; m.b = lez ? Math.min(a, b) : b; m.tl = O.FORMATY.find(f => f[0] === a && f[1] === b)[2]; } });
  $('plan').setAttribute('aria-label', tr('Kladečský plán, vzor se posouvá tažením nebo šipkami'));
  $('fVzor').innerHTML = Object.entries(O.VZORY).map(([k, v]) => `<option value="${k}" title="${esc(v.popis)}">${esc(v.nazev)}</option>`).join('');
  naZmenu('fVzor', v => {
    const p = pl(), m = mat(p.mat); p.dekor = {};
    if (v === 'sestihran') { let h = pr.materialy.find(x => x.tvar === 'sestihran'); if (!h) { h = O.novyMaterial({ nazev: tr('Šestihran 20 cm'), tvar: 'sestihran', a: 200, b: 200, barva: m.barva, cenaM2: m.cenaM2, ksBal: 28 }); pr.materialy.push(h); } p.mat = h.id; p.vzor = 'strih'; return; }
    p.vzor = v; if (v === 'vazba' && !(p.posun > 0 && p.posun < 100)) p.posun = 50; if (v === 'nahodna' && p.posun > 45) p.posun = 20;
    if (O.VZORY[v].dva && (!p.mat2 || p.mat2 === p.mat)) { let d = pr.materialy.find(x => x.id !== p.mat && x.tvar !== 'sestihran' && (v !== 'vetrnik' || x.a < m.a)); if (!d) { const s = Math.max(20, Math.min(m.a, m.b) / 2 - p.spara / 2); d = O.novyMaterial({ nazev: tr('Malá dlaždice'), a: v === 'rady' ? m.a : s, b: s, tl: m.tl, barva: '#7d8b96', cenaM2: m.cenaM2, ksBal: 0 }); pr.materialy.push(d); } p.mat2 = d.id; }
  });
  naZmenu('fPosun', v => { pl().posun = v; }); naZmenu('fPosunRychle', v => { if (v) pl().posun = +v; }); naZmenu('fUhelRychle', v => { if (v !== '') pl().uhel = +v; });
  for (const [id, k] of [['fStridat', 'stridat'], ['fN1', 'n1'], ['fN2', 'n2'], ['fUhel', 'uhel'], ['fOtocit', 'otocit'], ['fSpara', 'spara'], ['fOkraj', 'okraj'], ['fBarvaSpary', 'barvaSpary'], ['fMez', 'mez'], ['fOx', 'ox'], ['fOy', 'oy'], ['fNazev', 'nazev'], ['fTyp', 'typ'], ['fTopeni', 'topeni']]) naZmenu(id, v => { pl()[k] = v; });
  /** Změna celkové šířky nebo výšky: obrys se natáhne za krajní hranu, otvory zůstanou, kde jsou. */
  const roztahni = (o, v) => { const B = pl().body, b = O.box(B), a = b[o], c = b[o + 2]; if (B.length === 4) { for (const q of B) q[o] = a + (q[o] - a) * v / (c - a); } else for (const q of B) if (Math.abs(q[o] - c) < 0.5) q[o] = a + v; pohled.sedi = true; };
  naZmenu('fW', v => roztahni(0, v)); naZmenu('fH', v => roztahni(1, v));
  const otv = () => pl().otvory.find(x => vyb && x.id === vyb.id);
  naZmenu('oNazev', v => { const o = otv(); if (o) { if (v.trim()) o.nazev = v.trim(); else delete o.nazev; } }); for (const [id, k, f] of [['oX', 'x'], ['oY', 'y'], ['oW', 'w'], ['oH', 'h'], ['oD', 'r', v => v / 2]]) naZmenu(id, v => { const o = otv(); if (o) o[k] = f ? f(v) : v; });
  for (const [id, k] of [['nOdrezky', 'odrezky'], ['nVolne', 'volne'], ['nRez', 'rez'], ['nRezerva', 'rezerva'], ['nLepBal', 'lepidloBal'], ['nLepCena', 'lepidloCena'], ['nSpBal', 'sparaBal'], ['nSpCena', 'sparaCena'], ['nRezMat', 'rezMat']]) naZmenu(id, v => { pr.nakup[k] = v; });
  naZmenu('nZub', v => { pr.nakup.zub = +v; const h = O.HLADITKA.find(q => q.zub === +v); if (h) pr.nakup.lepidloKg = h.kg; }); naZmenu('nLep', v => { pr.nakup.lepidloKg = v; const h = O.HLADITKA.find(q => q.kg === v); pr.nakup.zub = h ? h.zub : 0; });
  function pridejMaterial(dekor) { const m = mat(pl().mat), n = O.novyMaterial(Object.assign(O.kopie(m), { id: O.noveId('m'), nazev: dekor ? tr('Dekor') : tr('Nová dlaždice'), barva: dekor ? '#4f86a6' : '#c9b79a' })); pr.materialy.push(n); if (dekor) dekorMat = n.id; else { pl().mat = n.id; pl().dekor = {}; } hotovo(); }

  /* ---------- nabídky a příkazy ---------- */
  function zavriNabidky() { document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  function otevriNabidku(n, b) { zavriNabidky(); n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = (r.bottom + 4) + 'px'; n.style.maxHeight = (innerHeight - r.bottom - 12) + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; }
  $('nabOtvor').innerHTML = Object.entries(O.OTVORY).map(([k, v]) => `<button class="tl" data-prikaz="ot-${k}">${{ okno: '🪟', dvere: '🚪', vana: '🛁', krabice: '🔌', prostup: '🚰', odpad: '🕳', vpust: '▦', jiny: '⬜' }[k]} ${esc(v.nazev)}</button>`).join('');
  document.addEventListener('click', e => {
    const n = e.target.closest('[data-nabidka]'); if (n) { const m = $(n.dataset.nabidka), byla = !m.hidden; if (byla) zavriNabidky(); else otevriNabidku(m, n); return; }
    const d = e.target.closest('[data-dekor]'); if (d) { if (d.dataset.dekor) dekorMat = d.dataset.dekor; else { pl().dekor = {}; hotovo(); } zavriNabidky(); return; }
    const t = e.target.closest('[data-nastroj]'); if (t) { zavriNabidky(); zvolNastroj(t.dataset.nastroj); return; }
    const z = e.target.closest('[data-zavri]'); if (z) { z.closest('dialog').close(); return; }
    const p = e.target.closest('[data-prikaz]'); if (p && !p.disabled) { zavriNabidky(); prikaz(p.dataset.prikaz); return; }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  document.querySelectorAll('dialog.okno').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  const pridejPlochu = o => { const p = pl(), typ = o.typ || 'stena', n = pr.plochy.filter(q => q.typ === typ).length + 1; pr.plochy.push(O.novaPlocha(Object.assign({ nazev: `${tr(typ === 'stena' ? 'Stěna' : 'Podlaha')} ${n}`, mat: p.mat, mat2: p.mat2, vzor: p.vzor, posun: p.posun, stridat: p.stridat, uhel: p.uhel, otocit: p.otocit, n1: p.n1, n2: p.n2, spara: p.spara, mez: p.mez, barvaSpary: p.barvaSpary, okraj: typ === 'podlaha' ? 5 : 3 }, o))); pr.aktivni = pr.plochy.length - 1; vyb = null; pohled.sedi = true; const v = O.najdiPocatek(pl(), pr.materialy, 'vyvazene')[0]; if (v) { pl().ox = r1(v.ox); pl().oy = r1(v.oy); } hotovo(); };
  function pridejOtvor(k) {
    const p = pl(), b = O.box(p.body), o = O.novyOtvor(k), W = b[2] - b[0], H = b[3] - b[1], pod = p.typ === 'podlaha';
    if (o.tvar === 'kruh') { o.x = b[0] + W / 2; o.y = b[1] + Math.min(o.y, H / 2); } else { o.w = Math.min(o.w, W * 0.8); o.h = Math.min(o.h, H); if (k !== 'dvere' && k !== 'vana') o.h = Math.min(o.h, H * 0.8); o.x = b[0] + Math.round((W - o.w) / 20) * 10; o.y = b[1] + Math.max(0, Math.min(pod && k !== 'vana' ? H / 2 - o.h / 2 : o.y, H - o.h)); }
    p.otvory.push(o); vyb = { typ: 'otvor', id: o.id }; nastroj = 'tvar'; $('skOtvory').open = true; hotovo();
  }
  const slug = s => (s || 'plan').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'plan';
  function stahni(data, jm, typ) { const b = data instanceof Blob ? data : new Blob([data], { type: typ || 'application/octet-stream' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = jm; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
  const jmeno = pri => slug(pr.nazev + (pri === undefined ? '' : ' ' + pl().nazev));
  const list = () => { if (casN || !N) nakup(); return V.listy(pr, RR, N, { co: { plan: true, kusy: false, rezani: false, nakup: false }, jen: pr.aktivni })[0]; };
  async function prikaz(k) {
    const p = pl();
    if (k.startsWith('ot-')) return pridejOtvor(k.slice(3));
    if (k.startsWith('zx-') || k.startsWith('zy-')) { Object.assign(p, O.zarovnej(p, pr.materialy, { [k[1]]: k.slice(3) })); p.ox = r1(p.ox); p.oy = r1(p.oy); return hotovo(); }
    if (k.startsWith('z-')) { const q = k.slice(2); gui[q] = !gui[q]; pis(KGUI, gui); vypisTlacitka(); return kresli(); }
    if (haky.prikazy[k] && haky.prikazy[k](k) !== false) return;   // false = nech to na původním příkazu
    switch (k) {
      case 'zpet': return vrat(-1); case 'znovu': return vrat(1);
      case 'magnet': gui.magnet = !gui.magnet; pis(KGUI, gui); return vypisTlacitka();
      case 'plus': return priblizit(1.3); case 'minus': return priblizit(1 / 1.3); case 'prizpusobit': pohled.sedi = true; return kresli();
      case 'novy': return oknoNovy(); case 'moje': return oknoMoje(); case 'pudorys': return oknoPudorys(); case 'napoveda': return $('dlgNapoveda').showModal();
      case 'prejmenovat': { const t = await Dialog.zeptej('Název projektu', pr.nazev); if (t && t.trim()) { pr.nazev = t.trim().slice(0, 120); hotovo(); } return; }
      case 'kopie': { const x = O.kopie(pr); x.id = O.noveId('obk'); x.nazev = pr.nazev + ' (' + tr('kopie') + ')'; nactiProjekt(x); return Dialog.info('Pracujete v kopii, původní projekt zůstal beze změny.'); }
      case 'json': return stahni(JSON.stringify(pr, null, 1), jmeno() + '.json', 'application/json');
      case 'otevrit': $('soubor').value = ''; return $('soubor').click();
      case 'plStena': return pridejPlochu({ typ: 'stena', body: O.obdelnik(2400, 2000) }); case 'plPodlaha': return pridejPlochu({ typ: 'podlaha', body: O.obdelnik(2400, 1800) });
      case 'plL': return pridejPlochu({ typ: p.typ, body: O.tvarL(3000, 2400, 1600, 1200) });
      case 'plKopie': { const x = O.kopie(p); x.id = O.noveId('p'); x.nazev = p.nazev + ' (' + tr('kopie') + ')'; pr.plochy.splice(pr.aktivni + 1, 0, x); pr.aktivni++; RR = []; klice = []; return hotovo(); }
      case 'plZrcadlo': O.zrcadli(p, pr.materialy); return hotovo();
      case 'plVlevo': case 'plVpravo': { const i = pr.aktivni, j = i + (k === 'plVlevo' ? -1 : 1); if (j < 0 || j >= pr.plochy.length) return; [pr.plochy[i], pr.plochy[j]] = [pr.plochy[j], pr.plochy[i]]; pr.aktivni = j; RR = []; klice = []; return hotovo(); }
      case 'plSmazat': if (pr.plochy.length < 2) return Dialog.info('Je to poslední plocha projektu, tu smazat nejde.'); pr.plochy.splice(pr.aktivni, 1); pr.aktivni = Math.max(0, pr.aktivni - 1); vyb = null; pohled.sedi = true; RR = []; klice = []; hotovo(); return Dialog.info('Plocha je smazaná. Vrátíte ji tlačítkem Zpět.');
      case 'matNovy': return pridejMaterial(false);
      case 'matSmazat': { const id = mat(p.mat).id, jinde = pr.plochy.filter(q => q !== p && (q.mat === id || q.mat2 === id || Object.values(q.dekor).includes(id) || q.pasy.some(z => z.mat === id))).length; if (jinde) return Dialog.info('Tuhle dlaždici používá i jiná plocha, nejdřív ji tam vyměňte.'); pr.materialy = pr.materialy.filter(m => m.id !== id); p.mat = pr.materialy[0].id; if (p.mat2 === id) p.mat2 = null; for (const q in p.dekor) if (p.dekor[q] === id) delete p.dekor[q]; for (const z of p.pasy) if (z.mat === id) z.mat = null; return hotovo(); }
      case 'seed': p.seed = (p.seed || 0) + 1; return hotovo();
      case 'bodPridat': { const B = p.body; let n = 0, d = -1; B.forEach((q, i) => { const c = B[(i + 1) % B.length], l = Math.hypot(c[0] - q[0], c[1] - q[1]); if (l > d) { d = l; n = i; } }); const a = B[n], c = B[(n + 1) % B.length]; B.splice(n + 1, 0, [r1((a[0] + c[0]) / 2), r1((a[1] + c[1]) / 2)]); vyb = { typ: 'bod', i: n + 1 }; nastroj = 'tvar'; return hotovo(); }
      case 'obrysObd': { const b = O.box(p.body); p.body = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]; return hotovo(); }
      case 'navazat': { const q = pr.plochy[pr.aktivni - 1]; if (!q || q.typ !== 'stena' || p.typ !== 'stena') return Dialog.info('Předchozí plocha v pořadí musí být stěna, která na tuhle navazuje zleva.'); MI.navazNa(pr, pr.aktivni, pr.aktivni - 1); p.ox = r1(p.ox); p.oy = r1(p.oy); return hotovo(); }
      case 'vyska': { if (p.typ !== 'stena') return Dialog.info('Vyberte stěnu, podle které se mají ostatní srovnat.'); let n = 0; const y0 = O.box(p.body)[1]; for (const q of pr.plochy) if (q !== p && q.typ === 'stena') { q.oy = r1(p.oy - y0 + O.box(q.body)[1] + (p.vyska0 || 0) - (q.vyska0 || 0)); n++; } hotovo(); return Dialog.info(n ? 'Spáry na všech stěnách jsou teď ve stejné výšce.' : 'V projektu je jen jedna stěna.'); }
      case 'nejlepsi': return oknoNejlepsi();
      case 'tisk': return oknoTisk();
      case 'svg': return stahni(P.svg(list(), { papir: '#ffffff' }), jmeno(1) + '.svg', 'image/svg+xml');
      case 'svg1': return stahni(P.svg(V.skutecna(p, R(), pr.materialy), { vzhled: 'plotr' }), jmeno(1) + '_1-1.svg', 'image/svg+xml');
      case 'dxf': return stahni(P.dxf([V.skutecna(p, R(), pr.materialy)], { vrstvy: ['tisk', 'pomoc', 'rez'] }), jmeno(1) + '.dxf', 'application/dxf');
      case 'csv': return stahni(V.csv(pr, RR, N), jmeno() + '_' + slug(tr('řezy')) + '.csv', 'text/csv;charset=utf-8');
      case 'png': { const a = list(), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(P.svg(a, { papir: '#ffffff' })); await im.decode(); const c = document.createElement('canvas'); c.width = 2400; c.height = Math.round(2400 * a.h / a.w); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toBlob(b => stahni(b, jmeno(1) + '.png')); }
    }
  }
  $('soubor').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; let x = null; try { x = O.normalizuj(JSON.parse(await f.text())); } catch (q) { /* není JSON */ } if (!x) return Dialog.chyba('Tohle není soubor kladečského plánu.'); x.id = O.noveId('obk'); nactiProjekt(x); Dialog.info('Projekt je načtený.'); });

  /* ---------- nejlepší umístění ---------- */
  let hleda = 0;
  function nahledPlochy(p, r) { const b = O.box(p.body), o = Math.max(b[2] - b[0], b[3] - b[1]) * 0.03, S = skladba(r); return `<svg viewBox="${b[0] - o} ${-b[3] - o} ${b[2] - b[0] + 2 * o} ${b[3] - b[1] + 2 * o}" data-i18n="ne"><g transform="scale(1 -1)"><path d="${cesta([p.body])}" fill="${esc(p.barvaSpary)}"/>${S.barvy.map(([c, d]) => `<path d="${d}" fill="${esc(c)}" stroke="rgba(0,0,0,.35)" stroke-width=".6" vector-effect="non-scaling-stroke"/>`).join('')}${S.rez ? `<path d="${S.rez}" fill="rgba(255,170,40,.35)"/>` : ''}${S.uz ? `<path d="${S.uz}" fill="rgba(225,40,30,.6)"/>` : ''}<path d="${cesta(p.otvory.map(O.obrysOtvoru))}" fill="var(--bg-panel)"/></g></svg>`; }
  function oknoNejlepsi() {
    const p = pl(), sten = pr.plochy.filter(q => q.typ === 'stena').length; $('hPevne').checked = false; $('hPevne').closest('label').hidden = !(p.typ === 'stena' && sten > 1); $('hRozsah').disabled = pr.plochy.length < 2; if (pr.plochy.length < 2) $('hRozsah').value = 'tato';
    $('hVysledky').innerHTML = ''; $('dlgNejlepsi').showModal(); if ($('hRozsah').value === 'tato') hledejPolohu();
  }
  $('hRozsah').addEventListener('change', () => { $('hPevne').disabled = $('hRozsah').value === 'vse'; $('hVysledky').innerHTML = ''; });
  $('hPriorita').addEventListener('change', () => { if ($('hRozsah').value === 'tato') hledejPolohu(); }); $('hPevne').addEventListener('change', () => hledejPolohu()); $('hHledat').addEventListener('click', () => hledejPolohu());
  $('dlgNejlepsi').addEventListener('close', () => { hleda++; });
  /** Generátor po dávkách, aby okno zůstalo živé. */
  function poDavkach(g, f) { const id = ++hleda; $('hPrubeh').hidden = false; $('hHledat').disabled = true; const kr = () => { if (id !== hleda) { $('hHledat').disabled = false; return; } const t = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t < 24); if (r.done) { $('hPrubeh').hidden = true; $('hHledat').disabled = false; f(r.value); } else { $('hPrubeh').firstElementChild.style.width = Math.round(100 * (r.value || 0)) + '%'; setTimeout(kr, 0); } }; kr(); }
  function hledejPolohu() {
    const prior = $('hPriorita').value, p = pl();
    if ($('hRozsah').value === 'vse') {
      const kop = O.kopie(pr); poDavkach(O.hledejVse(kop, prior), () => {
        const pred = RR.reduce((s, r) => s + r.uzkych, 0); kop.plochy.forEach((q, i) => { pr.plochy[i].ox = q.ox; pr.plochy[i].oy = q.oy; }); hotovo(); const po = RR.reduce((s, r) => s + r.uzkych, 0);
        $('hVysledky').innerHTML = `<div class="nalez ok" style="grid-column:1/-1"><span aria-hidden="true">✅</span><span>${po === pred ? `Všechny plochy jsou umístěné, úzkých dořezů: ${po}.` : `Všechny plochy jsou umístěné. Úzkých dořezů bylo ${pred}, teď je jich ${po}.`}</span></div>` + pr.plochy.map((q, i) => `<div class="volba">${nahledPlochy(q, RR[i])}<b data-i18n="ne">${esc(q.nazev)}</b><small><span>nejužší dořez</span> <span data-i18n="ne">${RR[i].nejmensi == null ? '–' : c1(RR[i].nejmensi) + ' mm'}</span></small></div>`).join('');
      }); return;
    }
    const idp = p.id;
    poDavkach(O.hledej(p, pr.materialy, prior, $('hPevne').checked && !$('hPevne').closest('label').hidden), S => {
      if (pl().id !== idp) return;
      $('hVysledky').innerHTML = S.length ? S.map((v, i) => { const q = Object.assign({}, p, { ox: v.ox, oy: v.oy }), r = O.rozloz(q, pr.materialy); return `<button class="volba" data-ox="${r1(v.ox)}" data-oy="${r1(v.oy)}">${nahledPlochy(q, r)}<b>${i ? `Varianta ${i + 1}` : 'Doporučeno'}</b><small><span>řezaných</span> ${v.rezanych} · <span>úzkých</span> ${v.uzkych}<br><span>nejužší dořez</span> <span data-i18n="ne">${v.nejmensi == null ? '–' : c1(v.nejmensi) + ' mm'}</span></small></button>`; }).join('') : '<p>Tuhle plochu rozkreslit nejde, podívejte se do záložky Kontrola.</p>';
    });
  }
  $('hVysledky').addEventListener('click', e => { const b = e.target.closest('[data-ox]'); if (!b) return; pl().ox = +b.dataset.ox; pl().oy = +b.dataset.oy; hotovo(); $('dlgNejlepsi').close(); });

  /* ---------- projekty ---------- */
  let maUkazky = false;
  function oknoNovy() {
    if (!maUkazky) { maUkazky = true; $('ukazky').innerHTML = window.OBKLADY_UKAZKY.map((u, i) => `<button class="volba" data-u="${i}"><span class="obr"></span><b>${esc(u.nazev)}</b><small>${esc(u.popis)}</small></button>`).join(''); let i = 0; const kr = () => { const u = window.OBKLADY_UKAZKY[i], b = $('ukazky').children[i]; if (!u) return; const x = u.udelej(), q = x.plochy[0]; b.querySelector('.obr').innerHTML = nahledPlochy(q, O.rozloz(q, x.materialy)); i++; setTimeout(kr, 10); }; setTimeout(kr, 60); }
    $('dlgNovy').showModal();
  }
  $('ukazky').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; const x = window.OBKLADY_UKAZKY[+b.dataset.u].udelej(); x.nazev = tr(x.nazev); for (const q of x.plochy) q.nazev = tr(q.nazev); for (const m of x.materialy) m.nazev = tr(m.nazev); $('dlgNovy').close(); nactiProjekt(x); });
  let bezMoje = 0;
  function vypisMoje() {
    const M = MOJE().map(z => { try { return { z, x: O.normalizuj(JSON.parse(z.data)) }; } catch (e) { return { z, x: null }; } }).filter(q => q.x), id = ++bezMoje;
    $('moje').innerHTML = M.length ? M.map(({ z, x }) => `<div class="volba${z.id === pr.id ? ' akt' : ''}" data-id="${esc(z.id)}"><span class="obr"></span><b data-i18n="ne">${esc(x.nazev)}</b><small data-i18n="ne">${new Date(+z.cas || 0).toLocaleDateString(window.I18N ? I18N.locale : 'cs-CZ')} · ${x.plochy.length} ×</small><div class="tlacitka"><button class="tl" data-co="otevri">Otevřít</button><button class="tl nebezpeci" data-co="smaz" title="Smazat projekt" aria-label="Smazat projekt">🗑</button></div></div>`).join('') : '<p>Zatím tu nic není. Projekt se uloží sám po první úpravě.</p>';
    const obr = [...$('moje').querySelectorAll('.obr')]; let i = 0;   // náhledy po dávkách, u desítek projektů by okno jinak čekalo
    const kr = () => { if (id !== bezMoje || !$('dlgMoje').open && i) return; const t = performance.now(); while (i < M.length && performance.now() - t < 20) { const x = M[i].x, q = x.plochy[0]; obr[i].innerHTML = nahledPlochy(q, O.rozloz(q, x.materialy)); i++; } if (i < M.length) setTimeout(kr, 0); }; kr();
  }
  function oknoMoje() { vypisMoje(); $('dlgMoje').showModal(); }
  $('moje').addEventListener('click', async e => { const b = e.target.closest('[data-co]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, M = MOJE(), z = M.find(x => x.id === id); if (!z) return; if (b.dataset.co === 'smaz') { if (!await Dialog.potvrd(`Smazat projekt „${z.nazev}“ z tohoto prohlížeče?`)) return; pis(KMOJE, MOJE().filter(x => x.id !== id)); return vypisMoje(); } const x = O.normalizuj(JSON.parse(z.data)); $('dlgMoje').close(); if (x) nactiProjekt(x); });

  /* ---------- převzetí z Půdorysu (jen čtení) ---------- */
  const skript = src => new Promise((ok, ne) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ne(new Error(src)); document.head.appendChild(s); });
  async function projektyPudorysu() {
    const S = []; const akt = cti('webapp_pudorys', null); if (akt && Array.isArray(akt.patra)) S.push(akt);
    try { // databázi jen otevřít, když už existuje – jinak by ji prázdnou založila tahle stránka
      const D = indexedDB.databases ? await indexedDB.databases() : [];
      if (D.some(d => d.name === 'webapp_pudorys_projekty')) await new Promise(ok => { const r = indexedDB.open('webapp_pudorys_projekty'); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => ok(); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('projekty')) { db.close(); return ok(); } const g = db.transaction('projekty', 'readonly').objectStore('projekty').getAll(); g.onsuccess = () => { for (const z of (g.result || []).sort((a, b) => b.cas - a.cas)) { try { const x = JSON.parse(z.data); if (!S.some(q => q.id === x.id)) S.push(x); } catch (e) { /* vadný záznam přeskočit */ } } db.close(); ok(); }; g.onerror = () => { db.close(); ok(); }; }; });
    } catch (e) { /* bez IndexedDB zůstane rozpracovaný projekt */ }
    return S;
  }
  let pud = [], pudM = [];
  async function oknoPudorys() {
    const S = await projektyPudorysu();
    try { if (!window.PUDJADRO) await skript('pudorys/jadro.js'); if (!window.PUDVYPOCTY) await skript('pudorys/vypocty.js'); } catch (e) { return Dialog.chyba('Výpočty Půdorysu se nepodařilo načíst.'); }
    pud = []; for (const x of S) { try { const y = O.kopie(x), M = window.OBKLADY_IMPORT.mistnosti(y, window.PUDJADRO, window.PUDVYPOCTY); if (M.length) pud.push({ x: y, M }); } catch (e) { console.warn('Projekt Půdorysu nejde přečíst', e); } }
    if (!pud.length) return Dialog.info('V tomto prohlížeči zatím není půdorys s uzavřenou místností. Nakreslete ho na stránce Půdorys a rozvody a vraťte se sem.');
    $('pProjekt').innerHTML = pud.map((q, i) => `<option value="${i}">${esc(q.x.nazev || '–')}</option>`).join(''); vypisMistnosti(); $('dlgPudorys').showModal();
  }
  function vypisMistnosti() { pudM = pud[+$('pProjekt').value].M; const k = pudM.findIndex(m => /koupel|wc|bath/i.test(m.nazev)); $('pMistnost').innerHTML = pudM.map((m, i) => `<option value="${i}">${esc(m.cislo + ' ' + m.nazev)} (${cis(m.plocha, 1)} m²)</option>`).join(''); if (k >= 0) $('pMistnost').value = k; vypisSteny(); }
  function vypisSteny() { const m = pudM[+$('pMistnost').value]; $('pSteny').innerHTML = '<label class="chk"><input type="checkbox" data-podlaha checked> <span>Podlaha</span></label>' + m.steny.map(s => `<label class="chk"><input type="checkbox" data-s="${s.i}" checked> <span>Stěna ${s.pismeno}: ${c1(s.delka)} mm, otvorů ${s.otvoru}, vývodů ${s.prvku}</span></label>`).join(''); }
  $('pProjekt').addEventListener('change', vypisMistnosti); $('pMistnost').addEventListener('change', vypisSteny);
  function prevezmi(novy) {
    const m = pudM[+$('pMistnost').value], st = [...$('pSteny').querySelectorAll('[data-s]')].filter(q => q.checked).map(q => +q.dataset.s), patro = pud[+$('pProjekt').value].x.patra[m.pi];
    const S = window.OBKLADY_IMPORT.plochy(m, { steny: st, podlaha: $('pSteny').querySelector('[data-podlaha]').checked, vyska: cislo($('pVyska')) || 2000, prvky: $('pPrvky').checked, vany: $('pVany').checked, prvkyPodlahy: patro.prvky }, window.PUDJADRO);
    if (!S.length) return Dialog.info('Vyberte aspoň jednu stěnu nebo podlahu.');
    const zak = pl(), M = novy ? [O.novyMaterial({ nazev: tr('Obklad') + ' 60 × 30', a: 600, b: 300 }), O.novyMaterial({ nazev: tr('Dlažba') + ' 60 × 60', a: 600, b: 600, barva: '#a9aeb2', ksBal: 4 })] : null;
    const x = novy ? O.novyProjekt({ nazev: m.nazev, materialy: M, plochy: [] }) : pr, od = x.plochy.length;
    const podl = pr.plochy.find(q => q.typ === 'podlaha') || zak, sten = pr.plochy.find(q => q.typ === 'stena') || zak;
    for (const q of S) { const z = q.typ === 'podlaha' ? podl : sten; if (novy) q.mat = M[q.typ === 'podlaha' ? 1 : 0].id; else Object.assign(q, { mat: z.mat, mat2: z.mat2, vzor: z.vzor, posun: z.posun, stridat: z.stridat, uhel: z.uhel, otocit: z.otocit, n1: z.n1, n2: z.n2, spara: z.spara, mez: z.mez, barvaSpary: z.barvaSpary }); x.plochy.push(q); }
    const g = O.hledejVse(Object.assign({}, x, { plochy: x.plochy.slice(od) }), 'vyvazene'); while (!g.next().done) { /* dopočítat */ }
    $('dlgPudorys').close(); if (novy) nactiProjekt(x); else { pr.aktivni = od; vyb = null; pohled.sedi = true; hotovo(); }
    Dialog.info(`Převzato ploch: ${S.length}. Rozměry před nákupem přeměřte.`);
  }
  $('pPridat').addEventListener('click', () => prevezmi(false)); $('pNovy').addEventListener('click', () => prevezmi(true));

  /* ---------- tisk ---------- */
  const archy = () => { if (casN || !N) nakup(); return V.listy(pr, RR, N, { format: $('tFormat').value, naSirku: $('tSmer').value === '1', co: { plan: $('tPlan').checked, kusy: $('tKusy').checked, rezani: $('tRezani').checked, nakup: $('tNakup').checked, postup: $('tPostup').checked }, jen: $('tCo').value === 'tato' ? pr.aktivni : null }); };
  function nahledTisku() { const jen = $('tCo').value === 'tato'; $('tRezani').disabled = $('tNakup').disabled = $('tPostup').disabled = jen; const A = archy(); $('tPocet').textContent = `Listů: ${A.length}`; $('tNahled').innerHTML = A.slice(0, 40).map(a => P.svg(a, { papir: '#ffffff' }).replace(/ width="[^"]*" height="[^"]*"/, ' style="width:100%;height:auto;display:block"')).join(''); $('tTisk').disabled = $('tPdf').disabled = !A.length; }
  function oknoTisk() { $('dlgTisk').showModal(); nahledTisku(); }
  ['tFormat', 'tSmer', 'tCo', 'tPlan', 'tKusy', 'tRezani', 'tNakup', 'tPostup'].forEach(id => $(id).addEventListener('change', nahledTisku));
  $('tTisk').addEventListener('click', () => { const A = archy(); if (A.length) P.tiskni(A, pr.nazev); });
  $('tPdf').addEventListener('click', async () => {
    $('tPdf').disabled = true;
    try {
      if (!window.jspdf) await skript('lib/jspdf.umd.min.js'); if (!(window.FONTY_JS || {})['LiberationSans-Regular.ttf']) await skript('stitky_panely/fonty/LiberationSans-Regular.ttf.js').catch(() => {});
      stahni(P.pdf(window.jspdf.jsPDF, archy(), { pismo: (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] }).output('blob'), jmeno() + '.pdf');
    } catch (e) { console.error(e); Dialog.chyba('PDF se nepodařilo vytvořit.'); } finally { $('tPdf').disabled = false; }
  });

  /* ---------- klávesy ---------- */
  document.addEventListener('keydown', e => {
    const vPoli = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox', okno = document.querySelector('dialog[open]'), ctrl = e.ctrlKey || e.metaKey, K = e.key.toLowerCase();
    if (e.key === 'Escape') { zavriNabidky(); return; } if (okno) return; if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
    if (ctrl) { const m = { s: 'json', o: 'otevrit', p: 'tisk' }[K]; if (m) { e.preventDefault(); return prikaz(m); } if (vPoli) return; if (K === 'z') { e.preventDefault(); return prikaz(e.shiftKey ? 'znovu' : 'zpet'); } if (K === 'y') { e.preventDefault(); return prikaz('znovu'); } return; }
    if (vPoli || e.altKey) return;
    const sip = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (sip && (e.target === svg || e.target === document.body)) {
      e.preventDefault(); const d = e.shiftKey ? 10 : 1, p = pl(), o = nastroj === 'tvar' && vyb && vyb.typ !== 'bod' && prvek(vyb.id), b = nastroj === 'tvar' && vyb && vyb.typ === 'bod' && p.body[vyb.i];
      if (o) { if (o.osa) o.v = r1(o.v + sip[o.osa === 'x' ? 0 : 1] * d); else { if (o.druh !== 'pas') o.x = r1(o.x + sip[0] * d); o.y = r1(o.y + sip[1] * d); } } else if (b) { b[0] = r1(b[0] + sip[0] * d); b[1] = r1(b[1] + sip[1] * d); } else { p.ox = r1(p.ox + sip[0] * d); p.oy = r1(p.oy + sip[1] * d); } return hotovo();
    }
    if (e.key === 'Delete' && vyb) { const p = pl(); if (vyb.typ === 'otvor') p.otvory = p.otvory.filter(o => o.id !== vyb.id); else if (vyb.typ === 'pas') p.pasy = p.pasy.filter(o => o.id !== vyb.id); else if (vyb.typ === 'dil') p.dilatace = p.dilatace.filter(o => o.id !== vyb.id); else if (p.body.length > 3) p.body.splice(vyb.i, 1); else return; vyb = null; return hotovo(); }
    if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); return prepni(pr.aktivni + (e.key === 'PageDown' ? 1 : -1)); }
    const m = { n: 'nejlepsi', m: 'magnet', 0: 'prizpusobit', '+': 'plus', '-': 'minus', v: 'p3d' }[K]; if (m) return prikaz(m); if ('123'.includes(e.key)) return zvolNastroj(['vzor', 'tvar', 'dekor'][+e.key - 1]);
  });
  addEventListener('resize', zavriNabidky); new ResizeObserver(() => kresliBrzy()).observe($('platno'));

  /* ---------- druhé okno ---------- */
  /** Stejný projekt otevřený ve dvou oknech: změna z druhého se převezme, jinak by ji první úprava tady tiše přepsala. Zpět vrátí stav před převzetím. */
  addEventListener('storage', e => {
    if (e.key === KMOJE && $('dlgMoje').open) vypisMoje(); if (e.key !== KLIC || !e.newValue) return;
    let x = null; try { x = O.normalizuj(JSON.parse(e.newValue)); } catch (q) { /* vadný zápis */ } if (!x || x.id !== pr.id) return;
    const akt = pl().id; x.aktivni = Math.max(0, x.plochy.findIndex(q => q.id === akt)); if (JSON.stringify(x) === JSON.stringify(O.normalizuj(O.kopie(pr)))) return;
    pr = x; vyb = null; zvyr = null; prepocti(); zapamatuj(); vse();
  });

  /* ---------- start ---------- */
  const ulozeny = O.normalizuj(cti(KLIC, null));
  if (ulozeny) nactiProjekt(ulozeny, { neukladat: true }); else { const x = window.OBKLADY_UKAZKY[0].udelej(); x.nazev = tr(x.nazev); for (const q of x.plochy) q.nazev = tr(q.nazev); for (const m of x.materialy) m.nazev = tr(m.nazev); nactiProjekt(x, { neukladat: true }); }
  /* vypsat záložku až po profi.js */
  zalozka(['souhrn', 'rezy', 'nakup', 'postup', 'kontrola'].includes(gui.zal) ? gui.zal : 'souhrn');
  window.OBKLADY_UI = { haky, moje: MOJE, $, esc, tr, cti, pis, pl, mat, nast, naZmenu, cislo, stahni, slug, jmeno, skript, poDavkach, nahledPlochy, kresli, kresliBrzy, vypisOtvory, vypisTlacitka, zalozka, prepni, set vyb(v) { vyb = v; }, set nastroj(v) { nastroj = v; }, prepocti: nakup, sedni() { pohled.sedi = true; },
    get pr() { return pr; }, get RR() { return RR; }, get N() { return N; }, pohled, gui, naObr, prikaz, nactiProjekt, hotovo, archy, get vyb() { return vyb; }, get nastroj() { return nastroj; } };   // pro testy
})();
