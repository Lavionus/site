/* ============================================================
   mramorovani/maska_ui.js – nápis nebo tvar bez barvy: pole v panelu Arch, posun myší, vlastní obrys ze SVG
   Upravuje masku horní vrstvy (p.maska). Masku uzavřené vrstvy drží krok otisk, prohodit je jde v postupu.
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, MA = window.MRAMOR_MASKA, M = window.MRAMOR, { $, T, zaok } = U;
  const TVARY = [['', 'žádný'], ['obdelnik', 'obdélník'], ['stitek', 'knižní štítek'], ['oval', 'ovál'], ['srdce', 'srdce'], ['hvezda', 'hvězda'], ['list', 'list'], ['vlastni', 'vlastní (SVG)']];
  const nova = tvar => { const p = U.p; return { tvar: tvar || '', text: '', obrat: false, obtah: true, x: zaok(p.sirka / 2), y: zaok(p.vyska / 2), sirka: zaok(Math.min(p.sirka * 0.55, p.vyska * 0.8)), vyska: zaok(Math.min(p.sirka * 0.32, p.vyska * 0.4)), uhel: 0, pismo: 'marcellus', velikost: zaok(Math.min(p.sirka, p.vyska) / 9), radky: 1.6, _arch: p.sirka + '×' + p.vyska }; };
  const POMERY = { obdelnik: 0.58, stitek: 0.58, oval: 0.7, srdce: 0.92, hvezda: 0.95, list: 1.6 };      // výška : šířka, plocha tvaru při přepnutí zůstane
  let rozpis = null, posun = false, chyt = null;  // rozpis = rozepsaná maska, která ještě nic nezakrývá

  const platna = m => M.opravMasku(m, U.p.sirka, U.p.vyska);
  function zmen(hotovo) { const m = platna(rozpis); if (m) U.p.maska = m; /* kopie srovnaná do mezí */ else delete U.p.maska; if (hotovo) U.zapis(); if (!hotovo || !hotovo.klid) U.prekresli(); stav(); U.kresliNad(); }
  function stav() {
    const m = U.p.maska, q = $('maskaStav'); if (!q) return; if (!m) { q.textContent = ''; return; }
    q.textContent = m.obrat ? T('Barva chytí jen uvnitř.') : T('Uvnitř zůstane papír bez barvy.'); const f = MA.fonty[m.pismo];
    if (m.text.trim() && !f) MA.pismo(m.pismo).then(stav, () => {});       // chybějící znaky jdou poznat až s načteným písmem
    if (m.text && f) { const ch = MA.obrysTextu(f, m).chybi; if (ch) q.textContent += ' ' + T('Písmo neumí znaky: {znaky}', { znaky: [...new Set(ch)].join(' ') }); }
    if (!m.obtah && (!m.text.trim() || f) && ztraciSe()) q.textContent += ' ' + T('Na tomto vzoru splývá s okolím. Pomůže obtažený okraj.');
  }
  /* splývá okraj masky s papírem? Měří se na hrubém obrazu celého archu, výsledek platí do další změny */
  let mereno = null, splyva = false;
  function ztraciSe() { const n = U.dily && U.nahled; if (!n) return false; if (mereno !== n) { mereno = n; splyva = false; try { const q = MA.dopln({ maska: Object.assign({}, U.p.maska) }).maska; splyva = MA.citelnost(n.c.getContext('2d').getImageData(0, 0, n.w, n.h).data, n.w, n.h, U.p.sirka / n.w, MA.sestav(q, U.p.sirka, U.p.vyska, U.p.dlazdice)) < MA.DOST; } catch (e) { console.warn(e); } } return splyva; }
  U.poMasce = () => { if ($('maskaStav')) stav(); };
  let podpis = '';
  function kresli() {                             // volá se při každé obnově panelů
    const kam = $('maskaPole'); if (!kam) return; const p = U.p; if (p.maska) { rozpis = rozpis || {}; for (const k of Object.keys(rozpis)) delete rozpis[k]; Object.assign(rozpis, p.maska); } else if (rozpis && (platna(rozpis) || rozpis._arch !== p.sirka + '×' + p.vyska)) rozpis = null;
    $('maskaDet').querySelector('summary small').textContent = p.maska ? (p.maska.text ? '„' + p.maska.text.split('\n')[0].slice(0, 16) + '“' : T((TVARY.find(t => t[0] === p.maska.tvar) || TVARY[0])[1])) : '';
    const s = JSON.stringify([rozpis && rozpis.tvar, !!(rozpis && rozpis.text), !!p.maska, p.sirka, p.vyska]); if (podpis === s && kam.contains(document.activeElement)) return stav(); podpis = s;
    const m = rozpis || (rozpis = nova()); kam.textContent = '';
    const h = document.createElement('div'); h.innerHTML = '<label for="maText">Nápis</label><textarea id="maText" rows="2" maxlength="200" data-i18n="ne"></textarea><div class="m2"><div><label for="maPismo">Písmo</label><select id="maPismo"></select></div><div><label for="maTvar">Tvar</label><select id="maTvar"></select></div></div>'; kam.append(h);
    $('maText').value = m.text; $('maPismo').innerHTML = MA.PISMA.map(q => `<option value="${q[0]}">${q[1]}</option>`).join(''); $('maPismo').value = m.pismo; $('maTvar').innerHTML = TVARY.map(q => `<option value="${q[0]}">${q[1]}</option>`).join(''); $('maTvar').value = m.tvar;
    let cas = 0; $('maText').oninput = e => { m.text = e.target.value; clearTimeout(cas); cas = setTimeout(() => zmen(), 250); }; $('maText').onchange = e => { clearTimeout(cas); m.text = e.target.value; zmen(true); kresli(); };
    $('maPismo').onchange = e => { m.pismo = e.target.value; zmen(true); }; $('maTvar').onchange = e => { if (e.target.value === 'vlastni' && !(m.body && m.body.length)) { e.target.value = m.tvar; $('maSoubor').click(); return; } m.tvar = e.target.value; if (POMERY[m.tvar]) { const S = Math.sqrt(m.sirka * m.vyska), r = Math.sqrt(POMERY[m.tvar]); m.sirka = zaok(S / r); m.vyska = zaok(S * r); } zmen(true); kresli(); };
    const def = []; if (m.text) def.push(['velikost', 'Výška písma (mm)', 3, 150, 0.5]); if (m.tvar) def.push(['sirka', 'Šířka tvaru (mm)', 5, Math.max(100, p.sirka * 1.2), 1], ['vyska', 'Výška tvaru (mm)', 5, Math.max(100, p.vyska * 1.2), 1]);
    if (m.text || m.tvar) def.push(['uhel', 'Natočení (°)', -180, 180, 1], ['obtah', 'Obtáhnout okraj, ať je čitelný', 'ano'], ['obrat', 'Barva jen uvnitř, okolí čisté', 'ano']);
    U.pole(kam, def, m, (kl, v, hotovo) => { m[kl] = v; zmen(hotovo); });
    const t = document.createElement('div'); t.className = 'tlacitka';
    if (p.maska) { const b = U.tl('✥ Posunout myší', () => { posun = !posun; b.setAttribute('aria-pressed', posun); hlidejPosun(); }); b.id = 'maPosun'; b.setAttribute('aria-pressed', posun); t.append(b, U.tl('Na střed', () => { m.x = zaok(p.sirka / 2); m.y = zaok(p.vyska / 2); zmen(true); }), U.tl('Odebrat', () => { rozpis = null; posun = false; hlidejPosun(); delete U.p.maska; U.zmena(); })); }
    t.append(U.tl('Obrys ze souboru SVG…', () => $('maSoubor').click())); kam.append(t); const q = document.createElement('p'); q.className = 'pozn'; q.id = 'maskaStav'; kam.append(q); stav(); if (!p.maska && posun) { posun = false; hlidejPosun(); }
  }
  U.poArchu = kresli;

  /* ---------- posun po archu myší ---------- */
  function obrys(c, X, Y, dpr) {
    const m = U.p.maska; if (!m) return; const s = MA.tvar(m); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const r of s.concat(m.text && MA.fonty[m.pismo] ? MA.obrysTextu(MA.fonty[m.pismo], m).obrys : [])) for (const q of r) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); d = Math.min(d, q[1]); e = Math.max(e, q[1]); } if (a > b) return;
    const u = m.uhel * Math.PI / 180, z = (x, y) => [X(m.x + x * Math.cos(u) - y * Math.sin(u)), Y(m.y + x * Math.sin(u) + y * Math.cos(u))], o = 2; c.beginPath(); [[a - o, d - o], [b + o, d - o], [b + o, e + o], [a - o, e + o]].forEach((q, i) => { const v = z(...q); i ? c.lineTo(...v) : c.moveTo(...v); }); c.closePath();
    c.setLineDash([]); c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(0,0,0,.55)'; c.stroke(); c.setLineDash([6 * dpr, 5 * dpr]); c.lineWidth = 1.5 * dpr; c.strokeStyle = '#fff'; c.stroke(); c.setLineDash([]);
  }
  function hlidejPosun() { U.obrysMasky = posun ? obrys : null; U.mysMasky = posun ? mys : null; $('nad').classList.toggle('ruka', posun || U.nast.nastroj === 'ruka'); U.kresliNad(); }
  function mys(co, q) {
    const m = U.p.maska; if (!m) return false; if (co === 'dolu') { chyt = [q[0] - m.x, q[1] - m.y]; return true; } if (!chyt) return false;
    if (co === 'tah') { m.x = zaok(M.mez(q[0] - chyt[0], -50, U.p.sirka + 50)); m.y = zaok(M.mez(q[1] - chyt[1], -50, U.p.vyska + 50)); for (const [k, s] of [['x', U.p.sirka / 2], ['y', U.p.vyska / 2]]) if (Math.abs(m[k] - s) < 1.5) m[k] = zaok(s); if (rozpis) Object.assign(rozpis, { x: m.x, y: m.y }); U.kresliNad(); return true; }
    chyt = null; zmen(true); return true;
  }

  /* ---------- obrys ze SVG: soubor se jen čte, do stránky z něj nic nevstupuje ---------- */
  function zeSvg(text) {
    const d = new DOMParser().parseFromString(text, 'image/svg+xml'), z = d.documentElement; if (!z || z.nodeName.toLowerCase() !== 'svg' || d.querySelector('parsererror')) throw new Error('svg');
    const NS = 'http://www.w3.org/2000/svg', pom = document.createElementNS(NS, 'svg'); pom.setAttribute('style', 'position:absolute;left:-9999px;width:10px;height:10px'); document.body.append(pom); const smycky = [];
    try {
      const jdi = (e, kam) => {
        for (const q of [...e.children]) {
          const n = q.localName; if (['g', 'svg', 'a'].includes(n)) { const g = document.createElementNS(NS, 'g'); if (q.getAttribute('transform')) g.setAttribute('transform', q.getAttribute('transform')); kam.append(g); jdi(q, g); continue; }
          if (!['path', 'polygon', 'polyline', 'rect', 'circle', 'ellipse'].includes(n) || q.getAttribute('fill') === 'none' || /fill\s*:\s*none/.test(q.getAttribute('style') || '')) continue;
          const c = document.createElementNS(NS, n); for (const a of ['d', 'points', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'transform']) if (q.hasAttribute(a)) c.setAttribute(a, q.getAttribute(a)); kam.append(c);
          const dily = n === 'path' ? podcesty(c.getAttribute('d') || '') : [null], T0 = c.getCTM(), K0 = pom.getCTM(), mat = K0 && T0 ? K0.inverse().multiply(T0) : T0;
          for (const dil of dily) { if (dil !== null) c.setAttribute('d', dil); let L = 0; try { L = c.getTotalLength(); } catch (x) { continue; } if (!(L > 0)) continue; const N = Math.min(600, Math.max(24, Math.round(L * 2))), v = []; for (let i = 0; i < N; i++) { const b = c.getPointAtLength(L * i / N), w = mat ? b.matrixTransform(mat) : b; v.push([w.x, w.y]); } smycky.push(v); }
        }
      };
      jdi(z, pom);
    } finally { pom.remove(); }
    let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const r of smycky) for (const q of r) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); e = Math.max(e, q[1]); } if (!(b - a > 0) || !(e - c > 0)) throw new Error('prazdne');
    const zjednodus = (r, t) => { const v = [r[0]]; for (const q of r) { const l = v[v.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= t) v.push(q); } return v; };
    let tol = (b - a + e - c) / 4000, vse = smycky.map(r => zjednodus(r, tol)); for (let i = 0; i < 12 && vse.reduce((s, r) => s + r.length, 0) > 5800; i++) { tol *= 1.6; vse = smycky.map(r => zjednodus(r, tol)); }
    return { body: vse.filter(r => r.length > 2).map(r => r.map(q => [Math.round(((q[0] - a) / (b - a) - 0.5) * 1e4) / 1e4, Math.round(((q[1] - c) / (e - c) - 0.5) * 1e4) / 1e4])), pomer: (b - a) / (e - c) };
  }
  /* cesta s víc podcestami → samostatné cesty (relativní m se převede na absolutní počátek) */
  function podcesty(d) {
    const v = d.match(/[Mm][^Mm]*/g) || []; if (v.length < 2) return [d]; const ven = [], p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); let bod = { x: 0, y: 0 };
    v.forEach((q, i) => { let s = q; if (q[0] === 'm' && i) { const m = q.match(/^m\s*([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)[\s,]*([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([\s\S]*)$/i); if (!m) return; const zb = m[3].trim(); s = `M${bod.x + +m[1]} ${bod.y + +m[2]}` + (/^[\d+.,-]/.test(zb) ? 'l' + zb.replace(/^,/, '') : zb); } ven.push(s); p.setAttribute('d', s); try { const uz = /z\s*$/i.test(s), b = uz ? p.getPointAtLength(0) : p.getPointAtLength(p.getTotalLength()); bod = { x: b.x, y: b.y }; } catch (e) { /* vadná část */ } });
    return ven;
  }
  $('maSoubor').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 4e6) throw new Error('velke'); const r = zeSvg(await f.text()), m = rozpis || (rozpis = nova()); m.body = r.body; m.tvar = 'vlastni'; const s = Math.min(U.p.sirka * 0.6, U.p.vyska * 0.6 * r.pomer); m.sirka = zaok(s); m.vyska = zaok(s / r.pomer); podpis = ''; zmen(true); kresli(); U.obnov(); } catch (x) { console.warn(x); Dialog.chyba(T('Ze souboru se nepodařilo získat plný obrys. Potřebuji SVG s vyplněnými tvary, ne s obrázkem nebo textem.')); } };
  U.zeSvg = zeSvg; U.novaMaska = nova;
})();
