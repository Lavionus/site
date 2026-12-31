/* Půdorys a rozvody – pohledy na stěny místnosti: výšky prvků, instalační zóny, kóty,
   přetahování prvků myší i prstem a listy do PDF. */
(function () {
'use strict';
const U = window.PUDORYS, J = window.PUDJADRO, W = window.PUDVYPOCTY;
const { V, bod, obdel, esc, geometrie, prepocitejTrasy, PRVKY, KAT_PRVKU, NABYTEK, TYPY_OTVORU } = J;
const { $ } = U;
let st = { klic: null, s: 0, prvek: null }, akt = null, tah = null;

/* Čelní značka prvku; [x, z] je střed, vrací polygony a čáry kolem něj. */
function tvarPrvku(e, x, z, barva, sel, px) {
  const P = [], b = sel ? 'vyber' : barva, zv = Math.max(1, Math.min(2.2, 1.1 * px));
  const r = (x0, z0, x1, z1, f) => P.push({ t: 'p', pts: obdel(x + x0, -(z + z1), x + x1, -(z + z0)), z: true, s: b, w: 1.3, f: f || 'papir', k: 'prvek', id: e.id });
  const l = (x0, z0, x1, z1, w) => P.push({ t: 'p', pts: [bod(x + x0, -(z + z0)), bod(x + x1, -(z + z1))], s: b, w: w || 1.2, np: true });
  const k = (dx, dz, rr, f) => P.push({ t: 'c', x: x + dx, y: -(z + dz), r: rr, s: b, w: 1.2, f: f || 'papir', k: 'prvek', id: e.id });
  const a = 4.1 * zv;
  switch (e.typ) {
    case 'zasuvka2': r(-2 * a, -a, 0, a); r(0, -a, 2 * a, a); k(-a, 0, 0.62 * a); k(a, 0, 0.62 * a); break;
    case 'zasuvka': case 'zasuvkaIP': r(-a, -a, a, a); k(0, 0, 0.62 * a); if (e.typ === 'zasuvkaIP') l(-a, a * 1.3, a, a * 1.3); break;
    case 'zasuvka400': r(-1.2 * a, -1.2 * a, 1.2 * a, 1.2 * a); k(0, 0, 0.8 * a); l(-0.4 * a, 0, 0.4 * a, 0, 2); break;
    case 'vypinac': case 'schodovy': r(-a, -a, a, a); r(-0.6 * a, -0.7 * a, 0.6 * a, 0.7 * a); if (e.typ === 'schodovy') { l(0, -0.4 * a, 0, 0.4 * a); } break;
    case 'vypinac2': r(-a, -a, a, a); r(-0.6 * a, -0.7 * a, 0, 0.7 * a); r(0, -0.7 * a, 0.6 * a, 0.7 * a); break;
    case 'radiator': { const L = (e.delka || 80) / 2; r(-L, 0, L, 60); for (let i = -L + 8; i < L - 3; i += 10) l(i, 5, i, 55, 0.6); break; }
    case 'rozvadec': r(-18, -25, 18, 25); l(-12, 12, 12, 12); l(-12, 0, 12, 0); l(-12, -12, 12, -12); break;
    case 'kotel': r(-22, 0, 22, 75); k(0, 25, 5); break;
    case 'zasobnik': r(-25, 0, 25, 110); break;
    case 'rozdelovac': r(-35, 0, 35, 45); break;
    case 'vztJednotka': r(-30, 0, 30, 60); break;
    case 'data': case 'tvz': case 'termostat': case 'zvonek': case 'zaluzie': r(-a, -a, a, a); P.push({ t: 't', x, y: -(z - 0.45 * a), txt: { data: 'D', tvz: 'TV', termostat: 'T', zvonek: '☎', zaluzie: '↕' }[e.typ], sw: 1.2 * a, f: b, np: true }); break;
    default: k(0, 0, a); k(0, 0, 0.3 * a, b);
  }
  return P;
}
/* Primitiva pohledu: x = cm od levého rohu při pohledu zevnitř, y = −výška. */
function primsPohledu(proj, pi, G, s, v, px, vybrany) {
  const p = proj.patra[pi], F = W.pohledSteny(proj, pi, G, s), { H, len } = F, pr = [];
  const R = (x0, z0, x1, z1, dal) => pr.push(Object.assign({ t: 'p', pts: obdel(x0, -z1, x1, -z0), z: true }, dal));
  R(0, 0, len, H, { f: 'papir', s: 'cara', w: 1.6, np: true });
  const deska = p.nabytek.some(n => ['linka', 'drez', 'sporak', 'ostruvek'].includes(n.typ) && F.nabytek.some(q => q.n === n));
  if (v.zony) {
    const Z = W.instalacniZony(F, deska);
    for (const z of Z) R(z.x0, z.z0, z.x1, z.z1, { f: 'zona', op: 0.32, np: true });
  }
  if (v.nabytek) for (const n of F.nabytek) {
    R(n.x0, 0, n.x1, Math.min(H, n.z1), { s: 'nabytek', w: 0.8, d: [5, 3], np: true });
    const jm = NABYTEK[n.n.typ].nazev, vel = 8.5 * px;
    if (U.sirkaTextu(jm, vel) < n.x1 - n.x0) pr.push({ t: 't', x: (n.x0 + n.x1) / 2, y: -Math.min(H, n.z1) + 11 * px, txt: jm, s: 8.5, f: 'nabytek', np: true });
  }
  for (const x of F.otvory) {
    const o = x.o, sklo = o.typ === 'okno' || o.typ === 'balkon';
    R(x.x0, x.z0, x.x1, x.z1, { f: 'papir', s: 'cara', w: 1.4, np: true });
    if (o.typ !== 'pruchod') R(x.x0 + 5, x.z0 + (sklo ? 5 : 0), x.x1 - 5, x.z1 - 5, { s: sklo ? 'sklo' : 'tenka', w: 0.9, np: true });
    pr.push({ t: 't', x: (x.x0 + x.x1) / 2, y: -(x.z0 + x.z1) / 2, txt: TYPY_OTVORU[o.typ].nazev, s: 8.5, f: 'tenka', np: true });
    pr.push({ t: 't', x: (x.x0 + x.x1) / 2, y: -(x.z0 + x.z1) / 2 + 11 * px, txt: U.fmtRozmer(o.sirka) + '/' + U.fmtRozmer(o.vyska) + (o.parapet ? ' P ' + U.fmtRozmer(o.parapet) : ''), s: 8.5, f: 'tenka', np: true });
  }
  for (const t of F.trasy) {
    const L = { s: t.def.barva, w: t.def.w, d: t.def.dash, np: true };
    for (const [a, b] of t.vodorovne) pr.push(Object.assign({ t: 'p', pts: [bod(a, -t.r.z), bod(b, -t.r.z)] }, L));
    for (const q of t.svisle) pr.push(Object.assign({ t: 'p', pts: [bod(q.x, -t.r.z), bod(q.x, -q.z)] }, L));
  }
  for (const q of F.prvky) {
    const bar = KAT_PRVKU[PRVKY[q.e.typ].kat].barva, sel = vybrany === q.e.id;
    pr.push(...tvarPrvku(q.e, q.x, q.z, bar, sel, px));
    const vys = { radiator: 60, rozvadec: 25, kotel: 75, zasobnik: 110, rozdelovac: 45, vztJednotka: 60 }[q.e.typ] || 4.5 * Math.max(1, Math.min(2.2, 1.1 * px));
    if (v.koty) pr.push({ t: 't', x: q.x, y: -(q.z + vys) - 4 * px, txt: (q.e.okruh ? q.e.okruh + ' · ' : '') + U.fmtRozmer(q.z), s: 8.5, f: sel ? 'vyber' : bar, halo: true, np: true });
  }
  if (v.koty) {
    const o = { px, tisk: true };
    const retez = (xs, off) => {
      const X = [...new Set([0, ...xs.map(q => Math.round(q * 10) / 10), Math.round(len * 10) / 10])].sort((a, b) => a - b).filter((q, i, A) => !i || q - A[i - 1] > 0.6);
      for (let i = 0; i < X.length - 1; i++) {
        const d = X[i + 1] - X[i], txt = U.fmtRozmer(d), uzke = U.sirkaTextu(txt, 10.5 * px) + 6 * px > d;
        U.kresliKotu(pr, { key: 'p' + off + i, P1: bod(X[i], 0), P2: bod(X[i + 1], 0), u: bod(1, 0), nn: bod(0, 1), off: off * px, hodnota: d, text: uzke ? '' : null }, o);
        if (uzke) pr.push({ t: 't', x: (X[i] + X[i + 1]) / 2 + 3 * px, y: (off + 5) * px, txt, s: 8.5, r: 90, a: 'start', f: 'kota', np: true });
      }
    };
    if (F.prvky.length) retez(F.prvky.map(q => q.x), 20);
    if (F.otvory.length) retez([].concat(...F.otvory.map(q => [q.x0, q.x1])), 46);
    retez([], F.otvory.length ? 70 : 46);
    U.kresliKotu(pr, { key: 'vyska', P1: bod(len, 0), P2: bod(len, -H), u: bod(0, -1), nn: bod(1, 0), off: 20 * px, hodnota: H }, o);
  }
  return { prims: pr, F };
}

/* ---------- okno ---------- */
function mistnosti() {
  const proj = U.proj, pi = proj.aktivni, p = proj.patra[pi], G = geometrie(p, pi);
  prepocitejTrasy(p, G);
  return { proj, pi, p, G, M: G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo)) };
}
function otevri(idPrvku, klic) {
  const { p, G, M } = mistnosti();
  if (!M.length) return U.toast('Nejdřív nakreslete aspoň jednu uzavřenou místnost.', true);
  if (!idPrvku) { const v = [...U.vyber()].find(s => s.startsWith('prvek:')); if (v) idPrvku = v.slice(6); }
  if (!klic) { const v = [...U.vyber()].find(s => s.startsWith('mistnost:')), m = v && M.find(x => x.zaznam && x.zaznam.id === v.slice(9)); if (m) klic = m.klic; }
  const e = idPrvku && p.prvky.find(x => x.id === idPrvku);
  st.prvek = null;
  if (e && !klic) {
    const m = W.mistnostPrvku(G, e);
    if (m) {
      st.klic = m.klic; st.s = 0;
      W.stranyMistnosti(m).forEach((s, i) => { if (W.pohledSteny(U.proj, U.proj.aktivni, G, s).prvky.some(q => q.e.id === e.id)) { st.s = i; st.prvek = e.id; } });
    }
  } else if (klic) { st.klic = klic; st.s = 0; }
  if (!M.some(m => m.klic === st.klic)) { st.klic = M[0].klic; st.s = 0; }
  if (!$('#oknoPohledy').open) $('#oknoPohledy').showModal();
  vykresli();
}
const volby = () => ({ zony: $('#pohZony').checked, koty: $('#pohKoty').checked, nabytek: $('#pohNab').checked });
function vykresli(jenPlocha) {
  const { proj, pi, G, M } = mistnosti();
  const m = M.find(x => x.klic === st.klic) || M[0], S = W.stranyMistnosti(m);
  st.klic = m.klic; st.s = Math.min(st.s, S.length - 1);
  const s = S[st.s];
  if (!jenPlocha) {
    $('#pohMistnost').innerHTML = M.map(x => `<option value="${esc(x.klic)}"${x === m ? ' selected' : ''}>${esc(x.cislo + ' ' + W.nazevM(x))}</option>`).join('');
    $('#pohSteny').innerHTML = S.map((x, i) => `<button class="cip${i === st.s ? ' aktivni' : ''}" data-s="${i}">${x.pismeno} · ${U.fmtRozmer(x.len)}</button>`).join('');
  }
  const box = $('#pohPlocha');
  if (!box.firstElementChild) box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" data-i18n-platno="ne"></svg>';
  const svg = box.firstElementChild, w = svg.clientWidth || 800, h = svg.clientHeight || 420;
  const p = proj.patra[pi], H = Math.max(...s.useky.map(u => J.vyskaSteny(p, u.g.w)));
  const dole = volby().koty ? 104 : 16, z = Math.min((w - 74) / s.len, (h - 20 - dole) / H), px = 1 / z;
  const vx = -(w * px - s.len - 30 * px) / 2, vy = -H - 14 * px;
  svg.setAttribute('viewBox', `${vx} ${vy} ${w * px} ${h * px}`);
  const r = primsPohledu(proj, pi, G, s, volby(), px, st.prvek);
  svg.innerHTML = U.doSvg(r.prims, { px, barva: U.barvaObrazovka, tisk: true });
  akt = { proj, pi, p, G, m, s, F: r.F, vx, vy, px, svg };
  detail();
}
function planek() {
  const { m, s } = akt, b = U.boxBodu(m.rohy), o = Math.max(b[2] - b[0], b[3] - b[1]) * 0.08;
  const C = V.add(V.lerp(s.A, s.B, 0.5), V.mul(s.n, o * 2));
  return `<svg viewBox="${b[0] - o} ${b[1] - o} ${b[2] - b[0] + 2 * o} ${b[3] - b[1] + 2 * o}" style="width:64px;height:48px;flex:none" aria-hidden="true"><path d="M${m.rohy.map(q => q.x + ' ' + q.y).join('L')}Z" style="fill:none;stroke:var(--text-faint);stroke-width:${o * 0.35}"/><path d="M${s.A.x} ${s.A.y}L${s.B.x} ${s.B.y}" style="stroke:var(--accent);stroke-width:${o * 1.1}"/><text x="${C.x}" y="${C.y + o * 0.9}" text-anchor="middle" style="font-size:${o * 2.6}px;fill:var(--accent)">${s.pismeno}</text></svg>`;
}
function detail() {
  const el = $('#pohDetail'), q = akt.F.prvky.find(x => x.e.id === st.prvek);
  if (tah) { const i = el.querySelectorAll('input'); if (q && i.length >= 3) { i[0].value = U.fmtVstup(q.x); i[1].value = U.fmtVstup(akt.s.len - q.x); i[2].value = U.fmtVstup(q.z); } return; }
  if (!q) { el.innerHTML = planek() + `<span>${akt.F.prvky.length ? 'Prvek chytněte a přesuňte do výšky i do strany, nebo na něj klikněte a zadejte přesnou polohu.' : 'Na této stěně žádný prvek není.'}</span>`; return; }
  const j = U.jednotkaTxt(), pole = (n, v) => `<label>${n} <input type="text" inputmode="decimal" value="${v}"> ${j}</label>`;
  el.innerHTML = planek() + `<b style="color:var(--text)">${PRVKY[q.e.typ].nazev}</b>` + pole('od levého rohu', U.fmtVstup(q.x)) + pole('od pravého', U.fmtVstup(akt.s.len - q.x)) + pole('výška', U.fmtVstup(q.z)) +
    (PRVKY[q.e.typ].kat === 'elektro' && q.e.typ !== 'rozvadec' ? `<label>okruh <input type="text" value="${esc(q.e.okruh || '')}"></label>` : '');
  const [a, b, c, d] = el.querySelectorAll('input');
  const cis = (i, f) => { i.onchange = () => { const v = U.naCm(J.parseCislo(i.value)); if (Number.isFinite(v)) f(v); hotovo(); }; };
  cis(a, v => poloz(q.e, v, q.z)); cis(b, v => poloz(q.e, akt.s.len - v, q.z)); cis(c, v => poloz(q.e, q.x, v));
  if (d) d.onchange = () => { q.e.okruh = d.value.trim(); hotovo(); };
}
/* Posune prvek na stěně; do otvoru ani mimo stěnu ho nepustí jen meze stěny, otvory hlásí kontrola. */
function poloz(e, x, z) {
  const { s, F } = akt, k = V.dot(V.sub(e, s.A), s.n);
  x = J.cl(x, 1, s.len - 1); z = J.cl(z, 0, F.H);
  const q = V.add(V.add(s.A, V.mul(s.d, x)), V.mul(s.n, k));
  e.x = Math.round(q.x * 100) / 100; e.y = Math.round(q.y * 100) / 100; e.z = Math.round(z * 10) / 10;
}
function hotovo() { U.zmena(); vykresli(); }
const naStenu = ev => { const r = akt.svg.getBoundingClientRect(); return { x: akt.vx + (ev.clientX - r.left) * akt.px, z: -(akt.vy + (ev.clientY - r.top) * akt.px) }; };
const plocha = $('#pohPlocha');
plocha.addEventListener('pointerdown', ev => {
  if (!akt) return;
  const c = ev.target.closest('[data-k="prvek"]'), id = c && c.dataset.id;
  st.prvek = id || null;
  if (id) {
    const q = akt.F.prvky.find(x => x.e.id === id), b = naStenu(ev);
    tah = { e: q.e, dx: q.x - b.x, dz: q.z - b.z, start: b, pohnuto: false };
    try { plocha.setPointerCapture(ev.pointerId); } catch { /* */ }
    const t = tah; tah = null; vykresli(); tah = t;
  } else vykresli();
});
plocha.addEventListener('pointermove', ev => {
  if (!tah) return;
  const b = naStenu(ev);
  if (!tah.pohnuto && Math.hypot(b.x - tah.start.x, b.z - tah.start.z) < 4 * akt.px) return;
  tah.pohnuto = true;
  const kr = ev.ctrlKey ? 1 : 5;
  let x = Math.round((b.x + tah.dx) / kr) * kr; const z = Math.round((b.z + tah.dz) / kr) * kr;
  if (!ev.ctrlKey) for (const q of akt.F.prvky) if (q.e !== tah.e && Math.abs(q.x - b.x - tah.dx) < 4) x = q.x;      // srovnat pod / nad jiný prvek
  poloz(tah.e, x, z); vykresli(true);
});
const pust = () => { if (!tah) return; const p = tah.pohnuto; tah = null; if (p) hotovo(); };
plocha.addEventListener('pointerup', pust); plocha.addEventListener('pointercancel', pust);
$('#pohMistnost').onchange = e => { st = { klic: e.target.value, s: 0, prvek: null }; vykresli(); };
$('#pohSteny').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { st.s = +b.dataset.s; st.prvek = null; vykresli(); } };
for (const id of ['#pohZony', '#pohKoty', '#pohNab']) $(id).onchange = () => vykresli();
window.addEventListener('resize', () => { if ($('#oknoPohledy').open) vykresli(); });

/* ---------- PDF ---------- */
/* Pohledy naskládá na listy A4 na šířku; jen = klíč jediné místnosti (pak i stěny bez prvků). */
function listyPdf(D, patra, jen) {
  const PW = 297, PH = 210, ok = 12, proj = U.proj;
  let x = ok, y = 0, rada = 0, doc = null, n = 0;
  const novy = () => { doc = D.strana(PW, PH); doc.setTextColor(20, 20, 20); doc.setFontSize(12); doc.text(D.txt('Pohledy na stěny – ' + (proj.nazev || 'projekt')), ok, 13); x = ok; y = 18; rada = 0; };
  for (const pi of patra) {
    const p = proj.patra[pi], G = geometrie(p, pi); prepocitejTrasy(p, G);
    for (const m of G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) {
      if (jen && m.klic !== jen) continue;
      for (const s of W.stranyMistnosti(m)) {
        const F = W.pohledSteny(proj, pi, G, s);
        if (!jen && !F.prvky.length) continue;
        let M = 50; while (M < 200 && s.len * 10 / M > PW - 2 * ok - 14) M *= 2;
        const k = 10 / M, px = U.MM_NA_PX / k, w = s.len * k + 14, h = F.H * k + 32;
        if (!doc) novy();
        if (x + w > PW - ok && x > ok) { x = ok; y += rada; rada = 0; }
        if (y + h > PH - 7) novy();
        doc.setTextColor(20, 20, 20); doc.setFontSize(8.5);
        doc.text(D.txt(`${m.cislo} ${W.nazevM(m)} – stěna ${s.pismeno} (1 : ${M})`), x, y + 3);
        const r = primsPohledu(proj, pi, G, s, { zony: true, koty: true, nabytek: true }, px, null), ox = x, oy = y + 6 + F.H * k;
        U.kresliPrimsPdf(doc, r.prims, q => ox + q.x * k, q => oy + q.y * k, k, px, D.txt);
        x += w; rada = Math.max(rada, h); n++;
      }
    }
  }
  return n;
}
$('#pohPdf').onclick = async () => {
  try { const D = await U.novyPdf(); listyPdf(D, [akt.pi], akt.m.klic); D.doc.save(U.nazevSouboru('steny_' + akt.m.cislo) + '.pdf'); } catch (e) { console.error(e); U.toast('Export selhal: ' + e.message, true); }
};

window.PUDPOHLEDY = { otevri, vykresli, listyPdf, primsPohledu, stav: () => st, akt: () => akt };
})();
