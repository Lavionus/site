/* Patchwork – editor vlastního bloku. PATCH_EDITOR.otevri({def, nazev, barvy, hotovo(def)}) */
(function () {
  'use strict';
  const J = window.PATCH, $ = id => document.getElementById(id), tr = s => (window.I18N ? I18N.preloz(s) : s);
  const PALETA = ['#f1e8d6', '#2f5f8f', '#c0453b', '#d9a441', '#4f8a63', '#7a5a8c', '#8a9099', '#2b2f36', '#e39bb0', '#6fb3bf', '#8a5a34', '#b7c66a'];
  const NAR = { rez: 'Táhněte od bodu k bodu. Díl se rozřízne, když ho čára přejde celý.', barva: 'Klepnutím obarvíte díl vybranou látkou.', spoj: 'Klepněte na dva sousední díly. Spojí se, když nevznikne zub.' };
  let D = [], n = 4, role = [], barvy = [], nar = 'rez', akt = 1, hist = [], pos = -1, od = null, k = null, vyb = -1, hotovo = null;
  const V = 480, m = 14, u = () => (V - 2 * m) / n, krok = () => (n <= 6 ? 0.5 : 1);
  const r2 = v => Math.round(v * 100) / 100, cesta = (b, f) => 'M' + b.map(p => { const q = f(p); return r2(q[0]) + ' ' + r2(q[1]); }).join('L') + 'Z';
  const zap = () => { hist = hist.slice(Math.max(0, pos - 100), pos + 1); hist.push(JSON.stringify([D, n, role, barvy])); pos = hist.length - 1; };
  const vrat = d => { if (!hist[pos + d]) return; pos += d; [D, n, role, barvy] = JSON.parse(hist[pos]); vyb = -1; akt = Math.min(akt, role.length - 1); vse(); };
  /** Body i jejich obrazy podle volby Opakovat. */
  function obrazy(P) {
    const s = $('edSym').value, O = []; const ot = q => [n - q[1], q[0]], zr = q => [n - q[0], q[1]]; let Q = P;
    for (let i = 0; i < (s === 'otoc' || s === 'vse' ? 4 : 1); i++) { O.push(Q); if (s === 'zrcadlo' || s === 'vse') O.push(Q.map(zr)); Q = Q.map(ot); } return O;
  }
  const uvnitr = (p, b) => { let r = false; for (let i = 0, j = b.length - 1; i < b.length; j = i++) { const a = b[i], c = b[j]; if ((a[1] > p[1]) !== (c[1] > p[1]) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / (c[1] - a[1]) + a[0]) r = !r; } return r; };
  const dilNa = p => D.findIndex(d => { if (d.o) return uvnitr(p, d.b); const b = J.kladne(d.b); return b.every((q, i) => { const r = b[(i + 1) % b.length]; return (r[0] - q[0]) * (p[1] - q[1]) - (r[1] - q[1]) * (p[0] - q[0]) >= -1e-6; }); });
  const obl = () => D.some(d => d.o), OBL = 'Blok s oblouky se dá jen přebarvit. Řezat a spojovat jdou bloky z rovných dílů.';
  function kresli() {
    const f = ([x, y]) => [m + x * u(), m + y * u()], R = D.map((d, i) => `<path d="${cesta(d.b, f)}" fill="${barvy[d.r]}" stroke="${d.podklad ? 'none' : '#333'}" stroke-width="${i === vyb ? 5 : 1.4}"/>`);
    let g = ''; for (let i = 0; i <= n; i++) g += `M${m} ${r2(m + i * u())}H${V - m}M${r2(m + i * u())} ${m}V${V - m}`; R.push(`<path d="${g}" stroke="#000" stroke-opacity=".2" stroke-width=".8" stroke-dasharray="3 3" fill="none"/>`);
    if (nar === 'rez') { let t = ''; for (let y = 0; y <= n + 1e-9; y += krok()) for (let x = 0; x <= n + 1e-9; x += krok()) { const q = f([x, y]); t += `M${r2(q[0])} ${r2(q[1])}h.01`; } R.push(`<path d="${t}" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/><path d="${t}" stroke="#222" stroke-width="3.6" stroke-linecap="round"/>`); if (od && k) for (const [a, b] of obrazy([od, k])) { const A = f(a), B = f(b); R.push(`<path d="M${A}L${B}" stroke="#d3222a" stroke-width="3" stroke-linecap="round"/>`); } }
    $('edPlatno').setAttribute('viewBox', `0 0 ${V} ${V}`); $('edPlatno').innerHTML = R.join('');
  }
  function vse() {
    if (obl()) nar = 'barva'; kresli(); const f = (x, y) => ([a, b]) => [(a + x * n) * 60 / n, (b + y * n) * 60 / n]; let t = ''; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) t += D.map(d => `<path d="${cesta(d.b, f(x, y))}" fill="${barvy[d.r]}"/>`).join(''); $('edNahled').setAttribute('viewBox', '0 0 180 180'); $('edNahled').innerHTML = t;
    $('edRole').innerHTML = role.map((r, i) => `<div class="edrole"><button class="b" data-er="${i}" aria-pressed="${i === akt}" aria-label="${tr('Barvit touto látkou')}" style="background:${barvy[i]}"></button><input type="text" data-en="${i}" maxlength="40" value="${r.replace(/[&"<]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' }[c]))}" aria-label="${tr('Název látky')}" data-i18n="ne"><input type="color" data-ec="${i}" value="${barvy[i]}" aria-label="${tr('Barva')}" style="width:44px"></div>`).join('') + (role.length < 12 ? `<div class="tlacitka"><button class="tl" data-ed="role">➕ Další látka</button></div>` : '');
    document.querySelectorAll('[data-edn]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.edn === nar))); $('edRada').textContent = obl() ? tr(OBL) : tr(NAR[nar]); for (const b of document.querySelectorAll('[data-edn]')) b.disabled = obl() && b.dataset.edn !== 'barva'; $('edZpet').disabled = pos < 1; $('edZnovu').disabled = pos >= hist.length - 1; $('edN').value = n;
    const B = { n, dily: D }, P = J.pokryti(B), vs = J.maVsazeni(J.strom(D)); const S = vs ? null : D.length < 150 ? J.sekce(D) : null;
    $('edInfo').innerHTML = `<div class="nalez ${P.ok ? 'ok' : 'chyba'}"><span>${P.ok ? tr(`Díly pokrývají celý čtverec. Dílů: ${D.length}`) : tr('Díly nepokrývají celý čtverec.')}</span></div><div class="nalez ${vs ? 'var' : 'ok'}"><span>${vs ? tr('Blok potřebuje vsazovaný šev.') : obl() ? tr('Blok má šev po oblouku, řeže se podle šablon.') : tr('Blok jde sešít samými rovnými švy.') + (S ? ' ' + tr(`Částí pro šití přes papír: ${S.length}`) : '')}</span></div>`;
  }
  const bod = e => { const r = $('edPlatno').getBoundingClientRect(), s = V / r.width; return [((e.clientX - r.left) * s - m) / u(), ((e.clientY - r.top) * s - m) / u()]; };
  const uzel = p => p.map(v => Math.max(0, Math.min(n, Math.round(v / krok()) * krok())));
  $('edPlatno').addEventListener('pointerdown', e => {
    const p = bod(e); e.preventDefault(); if (nar === 'rez') { od = uzel(p); k = od; $('edPlatno').setPointerCapture(e.pointerId); return kresli(); }
    const i = dilNa(p); if (i < 0) return; if (nar === 'barva') { const S = obrazy([p]).map(q => dilNa(q[0])).filter(j => j >= 0); if (S.every(j => D[j].r === akt)) return; S.forEach(j => { D[j] = Object.assign({}, D[j], { r: akt }); }); zap(); return vse(); }
    if (vyb < 0 || vyb === i) { vyb = vyb === i ? -1 : i; return kresli(); } const N = J.spoj(D, vyb, i); vyb = -1; if (!N) { Dialog.info(tr('Tyhle díly spojit nejde, vznikl by zub.')); return kresli(); } D = N; zap(); vse();
  });
  $('edPlatno').addEventListener('pointermove', e => { if (od) { k = uzel(bod(e)); kresli(); } });
  $('edPlatno').addEventListener('pointerup', () => { if (!od) return; let z = 0; const pred = D; if (od[0] !== k[0] || od[1] !== k[1]) for (const [a, b] of obrazy([od, k])) { const r = J.rozrizni(D, a, b); D = r.dily; z += r.zmen; } od = k = null; if (D.length > 600) { D = pred; Dialog.info(tr('Tolik dílů už by nešlo ušít.')); return kresli(); } if (z) { zap(); vse(); } else kresli(); });
  $('edPlatno').addEventListener('pointercancel', () => { od = k = null; kresli(); });
  $('edN').innerHTML = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(v => `<option value="${v}">${v} × ${v}</option>`).join('');
  $('edN').addEventListener('change', async e => { const v = +e.target.value; if (D.length !== n * n && !(await Dialog.potvrd('Jiná mřížka začne s prázdným blokem. Pokračovat?'))) { e.target.value = n; return; } n = v; D = J.prazdny(n).dily; vyb = -1; zap(); vse(); });
  $('dlgEditor').addEventListener('input', e => { const c = e.target.dataset.ec, t = e.target.dataset.en; if (c != null) { barvy[c] = e.target.value; kresli(); } else if (t != null) role[t] = e.target.value; });
  $('dlgEditor').addEventListener('change', e => { if (e.target.dataset.ec != null || e.target.dataset.en != null) { zap(); vse(); } });
  $('dlgEditor').addEventListener('click', e => {
    const q = e.target.closest('button'); if (!q) return; if (q.dataset.edn) { nar = q.dataset.edn; vyb = -1; return vse(); } if (q.dataset.er) { akt = +q.dataset.er; nar = 'barva'; return vse(); }
    switch (q.dataset.ed) {
      case 'zpet': return vrat(-1); case 'znovu': return vrat(1); case 'smazat': D = J.prazdny(n).dily; vyb = -1; zap(); return vse();
      case 'role': role.push(tr('látka') + ' ' + (role.length + 1)); barvy.push(PALETA[(role.length - 1) % 12]); akt = role.length - 1; nar = 'barva'; zap(); return vse();
      case 'hotovo': { const uz = [...new Set(D.map(d => d.r))].sort((a, b) => a - b), B = J.overDef({ n, dily: D.map(d => Object.assign({}, d, { r: uz.indexOf(d.r) })), role: uz.map(i => role[i]), nazev: $('edNazev').value.trim() || tr('Vlastní blok') }); if (!B) return Dialog.chyba('Díly nepokrývají celý čtverec.'); $('dlgEditor').close(); return hotovo(B, uz.map(i => barvy[i])); }
    }
  });
  $('dlgEditor').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && e.target.type !== 'text') { e.preventDefault(); e.stopPropagation(); vrat(/y/i.test(e.key) || e.shiftKey ? 1 : -1); } });
  function otevri(o) {
    const B = o.def; hist = []; pos = -1; vyb = -1; nar = 'rez'; akt = 1; hotovo = o.hotovo; $('edSym').value = 'ne';
    if (B) { n = B.n; D = B.dily.map(d => Object.assign({ r: d.r, b: d.b.map(p => p.slice()) }, d.o ? { o: d.o.map(p => p.slice()) } : {}, d.podklad ? { podklad: true } : {})); role = B.role.map(tr); if (![...$('edN').options].some(q => +q.value === n)) $('edN').add(new Option(`${n} × ${n}`, n)); } else { n = 4; D = J.prazdny(n).dily; role = ['pozadí', 'tmavá', 'světlá'].map(tr); }
    barvy = role.map((_, i) => (o.barvy && o.barvy[i]) || PALETA[i % 12]); akt = Math.min(1, role.length - 1); $('edNazev').value = o.nazev || ''; zap(); $('dlgEditor').showModal(); vse();
  }
  /** Je v editoru něco, co by se zavřením ztratilo? */
  const zmeneno = () => $('dlgEditor').open && pos > 0;
  window.PATCH_EDITOR = { otevri, zmeneno, PALETA, stav: () => ({ D, n, role, barvy, nar }) };
})();
