/* Mýdla a svíčky – kresby do stránky (SVG text) a štítek k tisku. Rozměry štítku jsou v mm. */
(function () {
  'use strict';
  const J = window.MydlaJadro, F = J.fmt, tr = (s) => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const z = (x) => +x.toFixed(2);
  /** Datum 2026-12-30 česky 30. 12. 2026, anglicky 30 Dec 2026. */
  const datum = (d) => (!J.jeDatum(d || '') ? '' : document.documentElement.lang === 'en' ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : d.split('-').reverse().map(Number).join('. '));

  /* ---------- ukazatel přetučnění: pás od nejhoršího po nejlepší případ ---------- */
  function pretucneni(V) {
    if (!isFinite(V.sf) || !isFinite(V.sfMin)) return '';
    const a = Math.max(-60, Math.min(-6, Math.floor((V.sfMin - 3) / 5) * 5)), b = Math.min(100, Math.max(18, Math.ceil((V.sfMax + 2) / 5) * 5)), W = 460, x = (p) => 14 + (Math.min(b, Math.max(a, p)) - a) / (b - a) * (W - 28);
    const kr = b - a > 90 ? 20 : b - a > 40 ? 10 : 5; let osa = '';
    for (let p = Math.ceil(a / kr) * kr; p <= b; p += kr) osa += `<text x="${z(x(p))}" y="75" font-size="11" text-anchor="middle" fill="var(--text-muted)">${F(p)}${p === 0 ? ' %' : ''}</text>`;
    const zona = (p, q, c) => (q > p ? `<rect x="${z(x(p))}" y="34" width="${z(x(q) - x(p))}" height="14" fill="${c}"/>` : '');
    const zl = V.sfMin < 0, popis = Math.min(W - 160, Math.max(160, x(V.sf)));
    return `<svg viewBox="0 0 ${W} 82" role="img" aria-label="Přetučnění receptu">
      ${zona(a, 0, 'color-mix(in srgb,var(--danger) 60%,transparent)')}${zona(0, 3, 'color-mix(in srgb,var(--warn) 45%,transparent)')}${zona(3, Math.min(b, 10), 'color-mix(in srgb,var(--ok) 50%,transparent)')}${zona(Math.min(b, 10), b, 'color-mix(in srgb,var(--ok) 20%,transparent)')}
      <line x1="${z(x(0))}" x2="${z(x(0))}" y1="27" y2="61" stroke="var(--danger)" stroke-width="2"/>
      <rect x="${z(x(V.sfMin))}" y="51" width="${z(Math.max(3, x(V.sfMax) - x(V.sfMin)))}" height="8" rx="4" fill="${zl ? 'var(--danger)' : 'var(--accent)'}"/>
      <path d="M${z(x(V.sf))} 34l-6 -9h12z" fill="var(--text)"/><rect x="${z(x(V.sf) - 1.2)}" y="32" width="2.4" height="18" fill="var(--text)"/>
      <text x="${z(popis)}" y="18" font-size="13" font-weight="700" text-anchor="middle" fill="var(--text)">Odhad ${F(V.sf)} %, v nejhorším případě ${F(V.sfMin)} %</text>${osa}</svg>`;
  }

  /* ---------- forma v kosém průmětu s hladinou směsi a řezy ---------- */
  function forma(V) {
    const f = V.R.forma, pl = Math.max(0, Math.min(1, V.zaplneni / 100)), pretek = V.zaplneni > 103;
    const MY = 'color-mix(in srgb,var(--accent) 34%,var(--bg-panel))', MY2 = 'color-mix(in srgb,var(--accent) 52%,var(--bg-panel))', MY3 = 'color-mix(in srgb,var(--accent) 22%,var(--bg-panel))', OB = 'var(--text-muted)';
    let body = [], out = '';
    const pr = (x, y, h) => { const p = [(x - y) * 0.866, (x + y) * 0.42 - h]; body.push(p); return p.map((q) => z(q)).join(' '); };
    const plocha = (b, fill, extra) => { out += `<path d="M${b.join('L')}Z" fill="${fill}" stroke="${OB}" stroke-width="S1" stroke-linejoin="round" ${extra || ''}/>`; };
    const cara = (p, q, w) => { out += `<path d="M${p}L${q}" stroke="${OB}" stroke-width="${w || 'S1'}" fill="none"/>`; };
    const kota = [];
    if (f.tvar === 'kvadr') {
      const a = f.a, b = f.b, h = f.h, q = h * pl;
      plocha([pr(0, 0, 0), pr(a, 0, 0), pr(a, 0, h), pr(0, 0, h)], 'none'); plocha([pr(0, 0, 0), pr(0, b, 0), pr(0, b, h), pr(0, 0, h)], 'none');
      if (q > 0) { plocha([pr(0, b, 0), pr(a, b, 0), pr(a, b, q), pr(0, b, q)], MY); plocha([pr(a, 0, 0), pr(a, b, 0), pr(a, b, q), pr(a, 0, q)], MY2); plocha([pr(0, 0, q), pr(a, 0, q), pr(a, b, q), pr(0, b, q)], MY3); }
      if (V.kraji && q > 0) for (let i = 1; i <= Math.floor(a / f.platek + 1e-9) && i * f.platek < a - 0.5; i++) { cara(pr(i * f.platek, b, 0), pr(i * f.platek, b, q)); cara(pr(i * f.platek, b, q), pr(i * f.platek, 0, q)); }
      out += `<path d="M${pr(0, b, 0)}L${pr(0, b, h)}L${pr(a, b, h)}L${pr(a, b, 0)}M${pr(a, b, h)}L${pr(a, 0, h)}L${pr(a, 0, 0)}" fill="none" stroke="${OB}" stroke-width="S1"/>`;
      kota.push([a / 2, b, 0, F(a) + ' mm', 'end', -4, 12], [a, b / 2, 0, F(b) + ' mm', 'start', 4, 12], [a, 0, h / 2, F(h) + ' mm', 'start', 6, 0]);
    } else if (f.tvar === 'valec') {
      const r = f.d / 2, h = f.h, q = h * pl, ry = r * 0.42; body.push([-r, -h - ry], [r, ry]);
      const el = (y, fill) => `<ellipse cx="0" cy="${z(-y)}" rx="${z(r)}" ry="${z(ry)}" fill="${fill}" stroke="${OB}" stroke-width="S1"/>`;
      if (q > 0) { out += `<path d="M${z(-r)} ${z(-q)}V0A${z(r)} ${z(ry)} 0 0 0 ${z(r)} 0V${z(-q)}Z" fill="${MY}" stroke="${OB}" stroke-width="S1"/>`; if (V.kraji) for (let i = 1; i * f.platek < Math.min(q, h) - 0.5; i++) out += `<path d="M${z(-r)} ${z(-i * f.platek)}A${z(r)} ${z(ry)} 0 0 0 ${z(r)} ${z(-i * f.platek)}" fill="none" stroke="${OB}" stroke-width="S1"/>`; out += el(q, MY3); }
      out += `<path d="M${z(-r)} 0V${z(-h)}M${z(r)} 0V${z(-h)}M${z(-r)} 0A${z(r)} ${z(ry)} 0 0 0 ${z(r)} 0" fill="none" stroke="${OB}" stroke-width="S1"/>` + el(h, 'none');
      kota.push([null, r, -h / 2, F(h) + ' mm', 'start', 6, 4], [null, 0, ry, 'Ø ' + F(f.d) + ' mm', 'middle', 0, 15]);
    } else if (f.tvar === 'pulvalec') {
      const a = f.a, r = f.d / 2, n = 18, oblouk = (x) => Array.from({ length: n + 1 }, (_, i) => { const u = Math.PI * i / n; return pr(x, r - r * Math.cos(u), r - r * Math.sin(u)); });
      const o0 = oblouk(0), o1 = oblouk(a);
      plocha([...o0], 'none'); out += `<path d="M${o0[n]}L${o1[n]}L${o1.slice(Math.round(n * 0.72)).reverse().join('L')}L${o0[Math.round(n * 0.72)]}L${o0.slice(Math.round(n * 0.72)).join('L')}Z" fill="${MY}" stroke="${OB}" stroke-width="S1"/>`;
      plocha(o1, MY2); plocha([pr(0, 0, r), pr(a, 0, r), pr(a, f.d, r), pr(0, f.d, r)], pl > 0.97 ? MY3 : 'color-mix(in srgb,var(--accent) 12%,var(--bg-panel))');
      if (V.kraji) for (let i = 1; i * f.platek < a - 0.5; i++) cara(pr(i * f.platek, f.d, r), pr(i * f.platek, 0, r));
      kota.push([a / 2, f.d, r, F(a) + ' mm', 'end', -8, r * 0.9], [a, r, 0, 'Ø ' + F(f.d) + ' mm', 'middle', 6, 14]);
    } else {
      const n = Math.min(12, f.ks), s = 34; body.push([0, 0], [Math.min(n, 6) * (s + 8), Math.ceil(n / 6) * (s + 10)]);
      for (let i = 0; i < n; i++) { const x = (i % 6) * (s + 8), y = Math.floor(i / 6) * (s + 10); out += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="9" fill="none" stroke="${OB}" stroke-width="S1"/><clipPath id="mfk${i}"><rect x="${x + 1}" y="${y + 1}" width="${s - 2}" height="${s - 2}" rx="8"/></clipPath><rect x="${x + 1}" y="${z(y + 1 + (s - 2) * (1 - pl))}" width="${s - 2}" height="${z((s - 2) * pl)}" clip-path="url(#mfk${i})" fill="${MY}"/>`; }
      kota.push([null, Math.min(n, 6) * (s + 8) / 2 - 4, Math.ceil(n / 6) * (s + 10), `${f.ks} × ${F(f.ml)} ml`, 'middle', 0, 8]);
    }
    const xs = body.map((p) => p[0]), ys = body.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = 460, H = 200, k = Math.min((W - 130) / (x1 - x0 || 1), (H - 46) / (y1 - y0 || 1)), ox = W / 2 - (x0 + x1) / 2 * k, oy = 14 - y0 * k + Math.max(0, (H - 46 - (y1 - y0) * k) / 2);
    const texty = kota.map(([x, y, h, t, a, dx, dy]) => { const p = x == null ? [y, h] : [(x - y) * 0.866, (x + y) * 0.42 - h]; return `<text x="${z(ox + p[0] * k + dx)}" y="${z(oy + p[1] * k + dy)}" font-size="12" text-anchor="${a}" fill="var(--text)">${t}</text>`; }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Forma s mýdlem"><g transform="translate(${z(ox)} ${z(oy)}) scale(${k.toFixed(4)})">${out.replace(/"S1"/g, `"${(1.3 / k).toFixed(3)}"`)}</g>${texty}${pretek ? '<text x="8" y="18" font-size="13" font-weight="700" fill="var(--warn)">Přeteče</text>' : ''}</svg>`;
  }

  /* ---------- svíčka v řezu ---------- */
  function svicka(V) {
    const S = V.S, d = S.tvar === 'kvadr' ? Math.max(S.a, S.b) : S.tvar === 'ml' ? Math.cbrt(S.ml * 1000 * 4 / Math.PI) : S.d, h = S.tvar === 'koule' ? S.d : S.tvar === 'ml' ? d : S.h, nad = S.typ === 'nadoba';
    const W = 460, H = 230, k = Math.min(150 / d, 150 / h), w = d * k, v = h * k, cx = 200, y1 = 205, y0 = y1 - v, OB = 'var(--text-muted)', VO = 'color-mix(in srgb,var(--warn) 26%,var(--bg-panel))';
    let t = '';
    if (S.tvar === 'koule') t += `<circle cx="${cx}" cy="${z(y1 - v / 2)}" r="${z(w / 2)}" fill="${VO}" stroke="${OB}" stroke-width="1.4"/>`;
    else if (S.tvar === 'kuzel') t += `<path d="M${cx} ${z(y0)}L${z(cx + w / 2)} ${y1}H${z(cx - w / 2)}Z" fill="${VO}" stroke="${OB}" stroke-width="1.4" stroke-linejoin="round"/>`;
    else t += `<rect x="${z(cx - w / 2)}" y="${z(y0)}" width="${z(w)}" height="${z(v)}" rx="3" fill="${VO}" stroke="${OB}" stroke-width="1.4"/>`;
    if (V.vrstvy) {                                               // barevné vrstvy oříznuté tvarem svíčky
      const tvar = S.tvar === 'koule' ? `<circle cx="${cx}" cy="${z(y1 - v / 2)}" r="${z(w / 2)}"/>` : S.tvar === 'kuzel' ? `<path d="M${cx} ${z(y0)}L${z(cx + w / 2)} ${y1}H${z(cx - w / 2)}Z"/>` : `<rect x="${z(cx - w / 2)}" y="${z(y0)}" width="${z(w)}" height="${z(v)}" rx="3"/>`;
      t += `<clipPath id="svkorez">${tvar}</clipPath><g clip-path="url(#svkorez)">${V.vrstvy.map((c) => `<rect x="${z(cx - w / 2)}" y="${z(y1 - c.do * v)}" width="${z(w)}" height="${z((c.do - c.od) * v + 0.4)}" fill="${c.barva}"/>`).join('')}</g>${tvar.replace('/>', ` fill="none" stroke="${OB}" stroke-width="1.4"/>`)}`;
      for (const c of V.vrstvy) t += `<text x="${z(cx - w / 2 - (nad ? 14 : 8))}" y="${z(y1 - (c.od + c.do) / 2 * v + 4)}" font-size="12" fill="var(--text)" text-anchor="end">${c.i + 1}</text>`;
    }
    if (nad && S.tvar !== 'koule' && S.tvar !== 'kuzel') t += `<path d="M${z(cx - w / 2 - 5)} ${z(y0 - 16)}V${y1 - 2}q0 8 8 8H${z(cx + w / 2 - 3)}q8 0 8 -8V${z(y0 - 16)}" fill="none" stroke="${OB}" stroke-width="3" stroke-linecap="round"/>`;
    const p = z(y0 - 8), sir = V.sirka != null && V.sirka > 107 ? [-w / 5, w / 5] : [0];
    for (const o of sir) t += `<line x1="${z(cx + o)}" x2="${z(cx + o)}" y1="${p}" y2="${y1 - 3}" stroke="var(--text)" stroke-width="2" stroke-dasharray="4 2"/><path d="M${z(cx + o)} ${z(p - 26)}c7 10 9 14 9 19a9 9 0 0 1 -18 0c0 -5 2 -9 9 -19z" fill="var(--warn)"/><path d="M${z(cx + o)} ${z(p - 13)}c3 4 4 6 4 8a4 4 0 0 1 -8 0c0 -2 1 -4 4 -8z" fill="var(--bg-panel)" opacity=".75"/>`;
    const kx = cx + w / 2 + 16; const text = (x, y, s, a) => `<text x="${z(x)}" y="${z(y)}" font-size="12" fill="var(--text)" text-anchor="${a || 'start'}">${s}</text>`;
    if (S.tvar !== 'ml') {
      t += `<path d="M${z(kx)} ${z(y0)}V${y1}M${z(kx - 4)} ${z(y0)}h8M${z(kx - 4)} ${y1}h8" stroke="${OB}" fill="none"/>` + text(kx + 8, y1 - v / 2 + 4, F(h) + ' mm');
      t += text(cx, 226, (S.tvar === 'kvadr' ? `${F(S.a)} × ${F(S.b)}` : `Ø ${F(S.d)}`) + ' mm', 'middle');
    } else t += text(cx, 226, F(S.ml) + ' ml', 'middle');
    if (S.ks > 1) t += `<text x="26" y="112" font-size="30" font-weight="700" fill="var(--text-muted)">${S.ks}×</text>`;
    if (V.knot) t += `<path d="M${cx + 4} ${z(p + 3)}L${kx + 40} ${z(Math.max(14, p - 8))}" stroke="${OB}" fill="none" stroke-width=".8"/>` + text(kx + 43, Math.max(16, p - 6), 'Knot ke zkoušce');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Svíčka v řezu">${t}</svg>`;
  }

  /* ---------- řez várkou z více dílů: vrstvy v pravém poměru, mramor jen naznačený ---------- */
  function rezDily(V) {
    const f = V.R.forma, W = 460, H = 178, C = V.casti; if (!C) return '';
    const sir = f.tvar === 'kvadr' ? f.b : f.tvar === 'ml' ? 60 : f.d, vys = f.tvar === 'pulvalec' ? f.d / 2 : f.tvar === 'ml' ? 60 : f.h, k = Math.min(230 / sir, 140 / vys), w = sir * k, h = vys * k, x0 = 40, y1 = 160, mer = f.tvar === 'ml' ? 60 / f.h : 1, OB = 'var(--text-muted)';
    const obrys = f.tvar === 'pulvalec' ? `M${x0} ${z(y1 - h)}A${z(w / 2)} ${z(h)} 0 0 0 ${z(x0 + w)} ${z(y1 - h)}Z` : `M${x0} ${z(y1 - h)}V${y1}H${z(x0 + w)}V${z(y1 - h)}Z`;
    let t = `<clipPath id="mrez"><path d="${obrys}"/></clipPath><g clip-path="url(#mrez)">`; const vrch = Math.min(1, C[C.length - 1].do * mer / vys), hl = y1 - vrch * h;
    if (V.R.faze.vzor === 'mramor') {
      const pruhu = Math.max(3, Math.round(9 / C.length)), vlna = (x, y) => y + Math.sin(x / 31 + y / 13) * 9 + Math.sin(x / 13 + y / 29) * 4; let y = y1 + 26;
      for (let i = 0; i < (pruhu + 4) * C.length; i++) { const c = C[i % C.length], v = (y1 - hl) * c.podil / pruhu, b = []; for (let x = x0 - 4; x <= x0 + w + 6; x += 6) b.push(`${z(x)} ${z(vlna(x, y))}`); t += `<path d="M${b.join('L')}V${z(hl - 60)}H${x0 - 4}Z" fill="${c.barva}"/>`; y -= v; if (y < hl - 30) break; }
      t += `<rect x="${x0 - 2}" y="0" width="${z(w + 4)}" height="${z(hl)}" fill="var(--bg-panel)"/>`;
    } else for (const c of C) t += `<rect x="${x0}" y="${z(y1 - Math.min(vys, c.do * mer) * k)}" width="${z(w)}" height="${z(Math.max(0, (Math.min(vys, c.do * mer) - c.od * mer) * k) + 0.4)}" fill="${c.barva}"/>`;
    t += `</g><path d="${obrys}" fill="none" stroke="${OB}" stroke-width="1.4"/>`; const n = Math.min(26, 150 / C.length);
    C.forEach((c, i) => { const y = 24 + (C.length - 1 - i) * n; t += `<rect x="${z(x0 + w + 22)}" y="${z(y - 10)}" width="12" height="12" rx="2" fill="${c.barva}" stroke="${OB}" stroke-width=".8"/><text x="${z(x0 + w + 40)}" y="${z(y)}" font-size="12" fill="var(--text)">${i + 1} · ${F(c.podil * 100, 0)} %${V.R.faze.vzor === 'mramor' || f.tvar === 'ml' ? '' : ` · ${F(c.do - c.od, 0)} mm`}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Řez várkou s díly">${t}</svg>`;
  }

  /* ---------- zrání: vlastní vážení, proložená křivka a odhad do konce zrání ---------- */
  /** Z = MydlaDilna.zrani(), o = { konec dny do hotova, sucha g nebo null, jine: [[{t, ub}]] křivky dalších várek } – osa je úbytek v % první váhy. */
  function zrani(Z, o) {
    const W = o.sirka || 640, H = W < 480 ? 220 : 270, L = W < 480 ? 54 : 46, P = 14, T = 16, B = 34, b = Z.body, m = Z.model, posl = b[b.length - 1], tMax = Math.max(14, o.konec || 0, posl.t) * 1.04, g0 = b[0].g, ub = (g) => (1 - g / g0) * 100, sucha = o.sucha ? ub(o.sucha) : null;
    const uMax = Math.max(4, ...b.map((q) => q.ub), m ? ub(m.rozsah(tMax)[0]) : 0, ...(o.jine || []).flatMap((q) => q.filter((r) => r.t <= tMax).map((r) => r.ub))) * 1.18, uMin = Math.min(0, ...b.map((q) => q.ub)), x = (t) => L + t / tMax * (W - L - P), y = (u) => T + (u - uMin) / (uMax - uMin) * (H - T - B);
    let t = ''; const kr = uMax > 25 ? 10 : uMax > 11 ? 5 : uMax > 5 ? 2 : 1, kt = tMax > 220 ? 56 : tMax > 100 ? 28 : tMax > 45 ? 14 : 7;
    for (let u = 0; u <= uMax; u += kr) t += `<line x1="${L}" x2="${W - P}" y1="${z(y(u))}" y2="${z(y(u))}" stroke="var(--border)" stroke-width="1"/><text x="${L - 7}" y="${z(y(u) + 4)}" font-size="12" text-anchor="end" fill="var(--text-muted)">${u ? '−' : ''}${F(u)} %</text>`;
    for (let d = 0; d <= tMax; d += kt) if (x(d) < W - P - 36) t += `<text x="${z(x(d))}" y="${H - 12}" font-size="12" text-anchor="middle" fill="var(--text-muted)">${d}</text>`;
    t += `<text x="${W - P}" y="${H - 12}" font-size="12" text-anchor="end" fill="var(--text-muted)">dny</text>`;
    for (const q of o.jine || []) if (q.length > 1) t += `<polyline points="${q.filter((r) => r.t <= tMax).map((r) => `${z(x(r.t))},${z(y(r.ub))}`).join(' ')}" fill="none" stroke="var(--text-muted)" stroke-opacity=".4" stroke-width="1.5"/>`;
    if (o.konec && o.konec <= tMax) t += `<line x1="${z(x(o.konec))}" x2="${z(x(o.konec))}" y1="${T}" y2="${H - B}" stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="3 4"/><text x="${z(x(o.konec) - 5)}" y="${T + 11}" font-size="12" text-anchor="end" fill="var(--text)">hotovo</text>`;
    if (sucha != null && sucha < uMax) t += `<line x1="${L}" x2="${W - P}" y1="${z(y(sucha))}" y2="${z(y(sucha))}" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${L + 6}" y="${z(y(sucha) - 6)}" font-size="12" fill="var(--text)">všechna voda pryč</text>`;
    if (m && tMax > posl.t) {
      const N = 40, u = (i) => posl.t + (tMax - posl.t) * i / N, h = [], d = [], c = []; for (let i = 0; i <= N; i++) { const [a, e] = m.rozsah(u(i)); h.push(`${z(x(u(i)))} ${z(y(ub(e)))}`); d.unshift(`${z(x(u(i)))} ${z(y(ub(a)))}`); }
      for (let i = 0; i <= N; i++) c.push(`${z(x(u(i)))} ${z(y(ub(m.g(u(i)))))}`);
      t += `<path d="M${h.concat(d).join('L')}Z" fill="var(--accent)" fill-opacity=".16"/><path d="M${c.join('L')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 4"/>`;
    }
    t += `<polyline points="${b.map((q) => `${z(x(q.t))},${z(y(q.ub))}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2"/>`;
    for (const q of b) t += `<circle cx="${z(x(q.t))}" cy="${z(y(q.ub))}" r="4.5" fill="var(--accent)" stroke="var(--bg-panel)" stroke-width="2"/><circle cx="${z(x(q.t))}" cy="${z(y(q.ub))}" r="13" fill="transparent"><title>${datum(q.d)}: ${F(q.g)} g, −${F(q.ub)} %</title></circle>`;
    t += `<text x="${z(Math.min(W - 60, x(posl.t) + 9))}" y="${z(y(posl.ub) - 9)}" font-size="13" font-weight="700" fill="var(--text)">−${F(posl.ub)} %</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Úbytek hmotnosti při zrání">${t}</svg>`;
  }

  /* ---------- štítek ---------- */
  let platno = null; const PATKA = "Georgia,'Times New Roman',serif", BEZP = "'Segoe UI',Roboto,Arial,sans-serif";
  const sirka = (s, px, pismo, tuc) => { platno = platno || document.createElement('canvas').getContext('2d'); platno.font = `${tuc ? '700 ' : ''}${px * 10}px ${pismo}`; return platno.measureText(s).width / 10; };
  /** Vlastní piktogramy k požární bezpečnosti (kruh o poloměru 5, bez převzatých značek). */
  const plamen = (x, y, m, c) => `<path transform="translate(${x} ${y}) scale(${m})" d="M0 -3c1.6 2 2 2.9 2 3.9a2 2 0 0 1 -4 0c0 -1 .4 -1.9 2 -3.9z" fill="${c}"/>`;
  const PIKTO = [
    (c) => `<path d="M-3.6 -.9q3.6 -3.4 7.2 0q-3.6 3.4 -7.2 0z" fill="none" stroke="${c}" stroke-width=".55"/><circle cx="0" cy="-.9" r=".95" fill="${c}"/>` + plamen(0, 2.9, 0.42, c),
    (c) => `<circle cx="-1.5" cy="-2" r="1.05" fill="${c}"/><path d="M-1.5 -.8v2.3M-3 -.1h3M-1.5 1.5l-1.1 2M-1.5 1.5l1.1 2" stroke="${c}" stroke-width=".6" fill="none"/>` + plamen(2, 0.6, 0.55, c) + `<path d="M-3.5 3.5L3.5 -3.5" stroke="${c}" stroke-width=".6"/>`,
    (c) => plamen(-2.3, -0.3, 0.6, c) + `<path d="M2.6 -3v6M3.4 -3v6M-1.2 2.6h3M-1.2 2.6l.8 -.6M-1.2 2.6l.8 .6M1.8 2.6l-.8 -.6M1.8 2.6l-.8 .6" stroke="${c}" stroke-width=".5" fill="none"/><text x=".2" y="1.4" font-size="1.7" text-anchor="middle" fill="${c}" font-family="Arial">30</text>`,
    (c) => `<path d="M-2.2 3.4V-1.2" stroke="${c}" stroke-width=".9"/><path d="M-3.6 3.4h2.8" stroke="${c}" stroke-width=".7"/><path d="M-3.4 -1.2h1.8" stroke="${c}" stroke-width=".4"/><path d="M-.6 -2.2l3.4 2M-.6 -.2l3.4 -2" stroke="${c}" stroke-width=".5"/><circle cx="3.3" cy=".2" r=".7" fill="none" stroke="${c}" stroke-width=".45"/><circle cx="3.3" cy="-2.6" r=".7" fill="none" stroke="${c}" stroke-width=".45"/><text x="1.6" y="3.2" font-size="1.7" text-anchor="middle" fill="${c}" font-family="Arial">6 mm</text>`,
  ];
  const vetvicka = (x, y, uhel, m, c, zrc) => { let l = '<path d="M0 0Q6 -1.6 13 0" fill="none" stroke-width=".35"/>'; for (let i = 0; i < 5; i++) { const px = 2 + i * 2.2, py = -0.55 - Math.sin(i / 4 * Math.PI) * 0.35; l += `<path transform="translate(${z(px)} ${z(py)}) rotate(-48)" d="M0 0q1.1 -1 2.4 0q-1.3 1 -2.4 0z" fill="${c}" stroke="none"/><path transform="translate(${z(px + 0.6)} ${z(py + 0.1)}) rotate(48)" d="M0 0q1.1 -1 2.4 0q-1.3 1 -2.4 0z" fill="${c}" stroke="none"/>`; } return `<g transform="translate(${z(x)} ${z(y)}) rotate(${uhel}) scale(${m} ${zrc ? -m : m})" stroke="${c}">${l}</g>`; };
  /** E: { nazev, pod, tvar, w, h, styl, barva, g, sarze, datum, hotovo, slozeni, pozn, druh } → { svg, w, h, vejde } */
  function stitek(E) {
    const kruh = E.tvar === 'kruh', w = E.w, h = kruh ? E.w : E.h, r = w / 2, c = /^#[0-9a-f]{6}$/i.test(E.barva) ? E.barva : '#356b52', okraj = (E.styl === 'cista' ? 3.2 : 4.6) + (kruh ? 0.8 : 0);
    const volno = (y) => (kruh ? 2 * Math.sqrt(Math.max(0, (r - okraj) ** 2 - Math.max(Math.abs(y - r), 0) ** 2)) : w - 2 * okraj);
    const pata = [E.g > 0 ? `${F(E.g, 0)} g` : '', E.sarze ? `${tr('Šarže')} ${E.sarze}` : '', datum(E.datum) ? `${tr('Vyrobeno')} ${datum(E.datum)}` : '', datum(E.hotovo) && E.druh === 'mydlo' ? `${tr('Používat od')} ${datum(E.hotovo)}` : ''].filter(Boolean).map((q) => q.replace(/ /g, '\u00a0')).join('\u00a0· ');
    const pik = E.druh === 'svicka' ? Math.min(9, (w - 2 * okraj) / 4.6) : 0;
    const poskladej = (vel, nad, y0, jenMer) => {
      let y = y0, vejde = true; const radky = [];
      const odst = (text, px, pismo, tuc, barva, mez) => {
        for (const kus of String(text).split('\n')) { const slova = kus.split(/[ \t]+/).filter(Boolean); let r2 = '';
          const zap = () => { if (!r2) return; radky.push({ t: r2, y: y + px * 0.8, px, pismo, tuc, barva }); y += px * 1.22; r2 = ''; };
          for (const s of slova) { const zk = r2 ? r2 + ' ' + s : s, sir = Math.min(volno(y), volno(y + px)); if (sirka(zk, px, pismo, tuc) <= sir) r2 = zk; else { if (r2) zap(); r2 = s; if (sirka(s, px, pismo, tuc) > Math.min(volno(y), volno(y + px))) vejde = false; } } zap(); }
        y += mez || 0; };
      if (E.nazev) odst(E.nazev, nad, PATKA, true, c, nad * 0.1);
      if (E.pod) odst(E.pod, Math.max(vel, nad * 0.42), PATKA, false, '#444', 0);
      const mz = E.styl === 'bylinky' ? 1.9 : 0; y += vel * 0.45 + mz; const linka = y; y += vel * 0.75 + mz * 0.7;
      if (E.slozeni) odst(`${tr('Složení')}: ${E.slozeni}`, vel, BEZP, false, '#111', vel * 0.45);
      if (E.pozn) odst(E.pozn, vel, BEZP, false, '#111', vel * 0.45);
      let yp = null; if (pik) { yp = y + pik / 2; y += pik + vel * 0.5; if (volno(yp - pik / 2) < pik * 4.3 || volno(yp + pik / 2) < pik * 4.3) vejde = false; }
      if (pata) odst(pata, vel, BEZP, true, '#111', 0);
      return { y, radky, linka, yp, vejde };
    };
    let nej = null;
    for (let vel = Math.min(3.4, h / 14); vel >= 1.8; vel -= 0.1) for (const n of [3, 2.4, 1.9, 1.5]) {
      const start = kruh ? r * 0.28 : okraj, konec = kruh ? h - r * 0.2 : h - okraj; let L = poskladej(vel, vel * n, start); const vyska = L.y - start;
      if (!nej) nej = L;
      if (L.vejde && L.y <= konec) { const posun = (konec - start - vyska) / 2; if (posun > 0.2) { const L2 = poskladej(vel, vel * n, start + posun); if (L2.vejde && L2.y <= konec + 0.01) L = L2; } return hotovo(L, true); }
      nej = L;
    }
    return hotovo(nej, false);
    function hotovo(L, vejde) {
      let t = kruh ? `<circle cx="${r}" cy="${r}" r="${r - 0.1}" fill="#fff" stroke="#bbb" stroke-width=".2"/>` : `<rect x=".1" y=".1" width="${w - 0.2}" height="${h - 0.2}" rx="1.5" fill="#fff" stroke="#bbb" stroke-width=".2"/>`;
      if (E.styl !== 'cista') t += kruh ? `<circle cx="${r}" cy="${r}" r="${r - 2}" fill="none" stroke="${c}" stroke-width=".7"/><circle cx="${r}" cy="${r}" r="${r - 3.1}" fill="none" stroke="${c}" stroke-width=".25"/>` : `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="1.2" fill="none" stroke="${c}" stroke-width=".7"/><rect x="3.1" y="3.1" width="${w - 6.2}" height="${h - 6.2}" rx=".6" fill="none" stroke="${c}" stroke-width=".25"/>`;
      const y = L.linka, s = Math.min(volno(y) * 0.8, 60);
      if (E.styl === 'bylinky') { const m = Math.min(1, s / 30); t += vetvicka(w / 2 - 0.8, y, 180, m, c, true) + vetvicka(w / 2 + 0.8, y, 0, m, c); } else t += `<path d="M${z(w / 2 - s / 2)} ${z(y)}H${z(w / 2 + s / 2)}" stroke="${c}" stroke-width=".35"/>`;
      if (L.yp != null) PIKTO.forEach((f, i) => { t += `<g transform="translate(${z(w / 2 + (i - 1.5) * pik * 1.12)} ${z(L.yp)}) scale(${(pik / 10.6).toFixed(3)})"><circle r="4.9" fill="none" stroke="#111" stroke-width=".6"/>${f('#111')}</g>`; });
      for (const q of L.radky) t += `<text x="${w / 2}" y="${z(q.y)}" font-size="${z(q.px)}" text-anchor="middle" font-family="${esc(q.pismo)}"${q.tuc ? ' font-weight="700"' : ''} fill="${q.barva}">${esc(q.t)}</text>`;
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">${t}</svg>`, w, h, vejde };
    }
  }
  window.MydlaKresby = { pretucneni, forma, rezDily, zrani, svicka, stitek, datum, esc, tr };
})();
