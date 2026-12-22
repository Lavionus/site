/* Držák telefonu na prsty – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo pohled zboku (profil z manifoldu, jinak z jádra) v měřítku (1:1, když se vejde) s kótami: celková délka a výška,
   Ø otvorů pro prsty a malých otvorů, úhel α mezi hřbetem a zády telefonu (záda čárkovaně), úhel patky γ, délka patky;
   vedle řez deskou s tloušťkou T (a rozšířením patky W). Vpravo rozměry, kusovník, razítko a kontrolní úsečka.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, profil: [[x, y]…]…, kusovnik: [[název, ks, pozn.]], hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (stejný formát prvků jako zeton_vozik/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.DRZP;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [1, 0.75, 0.5, 0.4, 0.25];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const D = K.prumery(p);
    const r = [
      ['Otvory pro prsty', `${o.n} × Ø ${D.map(d => f(d, 1)).join(' / ')} mm`],
      ['Lem kroužku, můstek', `${f(p.prsty.lem)} / ${f(p.prsty.mustek)} mm`],
      ['Úhel α (záda telefonu – hřbet)', `${f(o.alfa, 1)}°${p.pata.rezim === 'delka' ? ` (${t('dopočítaný z délky patky')})` : ''}`],
      ['Úhel patky γ', `${f(p.pata.uhel, 0)}°`],
      ['Délka patky', `${f(o.delkaPatky, 1)} mm`],
      ['Naležato na stole', K.nalezato(p, o, true).lze ? `telefon od ${f(Math.ceil(K.nalezato(p, o, true).minDelka), 0)} mm` : t('nejde')],
      ['Kanál pro telefon', `${f(p.telefon.tloustka + p.telefon.vule, 2)} mm (${f(p.telefon.tloustka, 1)} + ${f(p.telefon.vule, 2)})`],
      ['Lem háčku (výška × tloušťka)', `${f(p.hak.vyska)} × ${f(p.hak.tloustka)} mm`],
      ['Deska T', `${f(p.deska.tloustka)} mm` + (p.pata.sirka > p.deska.tloustka + 0.5 ? `, ${t('patka')} ${f(p.pata.sirka)} mm` : '')],
      ['Hrany', p.hrany.druh === 'ostra' || o.rHran < 0.05 ? t('ostré') : `${t(K.NAZVY.hrany[p.hrany.druh])} R ${f(o.rHran, 2)} mm`],
    ];
    if (o.male.length) r.push(['Malé otvory', skupinyMale(o.male).join(', ') + ' mm']);
    if (p.hak.mezera > 0) r.push(['Mezera u kroužku', `${f(p.hak.mezera, 1)} mm`]);
    if (o.operka && o.operka.body) r.push(['Opěrka (šířka × výška)', `${f(o.operka.sirka)} × ${f(o.operka.vyska)} mm`]);
    if (o.odlehceni.length) r.push(['Odlehčení', skupinyMale(o.odlehceni).join(', ') + ' mm']);
    const so = K.soustava(p, o);
    if (so) r.push(['Soustava', `${so.kusu} × ${f(p.soustava.rozestup)} mm, ${t('špejle')} ${so.otvory.length} × Ø ${f(p.soustava.spejle)} × ${f(so.delkaSpejle, 0)}`]);
    if (o.hak.presah > 0.05) r.push(['Zobáček přes čelo', `${f(o.hak.presah, 2)} mm`]);
    return r;
  }

  /** Malé otvory po stejných průměrech: „2 × Ø 5“. */
  function skupinyMale(male) {
    const sk = new Map();
    for (const m of male) { const k = f(2 * m.r); sk.set(k, (sk.get(k) || 0) + 1); }
    return [...sk].map(([k, n]) => (n > 1 ? `${n} × ` : '') + 'Ø ' + k);
  }

  function vykres(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
    const sipka = (Q, ux, uy) => L([[Q[0] + ux * 2.2 - uy * 0.7, Q[1] + uy * 2.2 + ux * 0.7], Q, [Q[0] + ux * 2.2 + uy * 0.7, Q[1] + uy * 2.2 - ux * 0.7]], 0.18);
    const delkaTextu = txt => String(txt).length * 2.5 * 0.56 + 2;
    const kotaH = (x0, x1, y, yRef, txt) => {
      L([[x0, yRef + Math.sign(y - yRef)], [x0, y + Math.sign(y - yRef) * 1.5]], 0.18); L([[x1, yRef + Math.sign(y - yRef)], [x1, y + Math.sign(y - yRef) * 1.5]], 0.18);
      if (x1 - x0 >= delkaTextu(txt)) { L([[x0, y], [x1, y]], 0.18); sipka([x0, y], 1, 0); sipka([x1, y], -1, 0); T((x0 + x1) / 2, y - 0.8, txt, 2.5, 'c'); return; }
      L([[x0 - 4, y], [x1 + 4, y]], 0.18); sipka([x0, y], -1, 0); sipka([x1, y], 1, 0); T(x1 + 5, y + 0.9, txt, 2.5, 'l');
    };
    const kotaV = (y0, y1, x, xRef, txt) => {
      L([[xRef + Math.sign(x - xRef), y0], [x + Math.sign(x - xRef) * 1.5, y0]], 0.18); L([[xRef + Math.sign(x - xRef), y1], [x + Math.sign(x - xRef) * 1.5, y1]], 0.18);
      if (y1 - y0 >= delkaTextu(txt)) { L([[x, y0], [x, y1]], 0.18); sipka([x, y0], 0, 1); sipka([x, y1], 0, -1); T(x - 0.8, (y0 + y1) / 2, txt, 2.5, 'c', 90); return; }
      L([[x, y0 - 4], [x, y1 + 4]], 0.18); sipka([x, y0], 0, -1); sipka([x, y1], 0, 1); T(x - 1.2, (y0 + y1) / 2 + 0.9, txt, 2.5, 'r');
    };
    const oblouk = (c, r, a0, a1) => { const b = [], n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 0.08)); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; b.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } return b; };

    T(OK + 2, OK + 7, p.nazev || 'Držák telefonu na prsty', 4.5, 'l', 0, 60);
    T(W0 - OK - 2, OK + 7, 'Pohled zboku · tisk naplocho', 3.2, 'r');
    // profil v souřadnicích tisku (min 0); bez manifoldu obrys a kruhy z jádra
    const [dx, dy] = o.posun;
    const sh = q => [q[0] + dx, q[1] + dy];
    let polys = meta.profil;
    if (!polys || !polys.length) polys = [o.obrys.map(sh), ...o.kruhy.map(k => k.body.map(sh)), ...(o.ousko ? [o.ousko.body.map(sh)] : []), ...(o.operka && o.operka.body ? [o.operka.body.map(sh)] : []), ...o.diry.map(d => d.body.map(sh)), ...o.male.concat(o.odlehceni).map(d => d.body.map(sh))];
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pl of polys) for (const q of pl) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    const tel = o.telefon, Pp = sh(tel.P), Sp = sh(tel.S);
    const vrchTel = K.nastroje2D.pridej(Pp, tel.uv, Math.max(K.nastroje2D.sk(K.nastroje2D.odeber(Sp, Pp), tel.uv) + 12, 20));
    const bb = [Math.min(b[0], vrchTel[0]), b[1], Math.max(b[2], vrchTel[0] + 2), Math.max(b[3], vrchTel[1])];
    const plochaW = 128, plochaH = 150, x0p = OK + 24, y0p = OK + 18;
    let m = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) if ((bb[2] - bb[0]) * mm <= plochaW && (bb[3] - bb[1]) * mm + 14 <= plochaH) { m = mm; break; }
    const X = x => x0p + (x - bb[0]) * m, Y = y => y0p + (bb[3] - y) * m;
    const XY = q => [X(q[0]), Y(q[1])];
    for (const pl of polys) if (pl.length > 2) L(pl.map(XY), 0.3, true);
    // záda telefonu čárkovaně (od dna k opoře a dál) + obrys spodku telefonu
    L([XY(Pp), XY(vrchTel)], 0.2, false, 'c');
    L([XY(Pp), XY(K.nastroje2D.pridej(Pp, tel.nv, tel.t)), XY(K.nastroje2D.pridej(K.nastroje2D.pridej(Pp, tel.nv, tel.t), tel.uv, 18))], 0.15, false, 'c');
    // úhel α u dna: hřbet je svislý → svislice z P a záda telefonu
    {
      const r = 16 * m + 6, a0 = Math.PI / 2, a1 = Math.PI / 2 + K.rad(o.alfa);
      L([XY(Pp), [X(Pp[0]), Y(Pp[1]) - r - 3]], 0.15, false, 'c');
      // v papíru je osa y dolů → úhly zrcadlit
      L(oblouk(XY(Pp), r, -a0, -a1), 0.18);
      const am = -(a0 + a1) / 2;
      T(X(Pp[0]) + (r + 3) * Math.cos(am), Y(Pp[1]) + (r + 3) * Math.sin(am), `α ${f(o.alfa, 1)}°`, 2.6, 'r');
    }
    // úhel patky γ u paty
    {
      const O = sh([0, 0]), r = 9;
      const a0 = -Math.PI / 2, a1 = -Math.PI / 2 + K.rad(p.pata.uhel);
      L(oblouk(XY(O), r, a0, a1), 0.18);
      T(X(O[0]) + r * 0.6 + 2, Y(O[1]) - r * 0.6 - 1, `γ ${f(p.pata.uhel, 0)}°`, 2.4, 'l');
    }
    // průměry: otvory pro prsty popsané uvnitř, malé otvory odkazovou čarou doleva (mezi díl a kótu výšky)
    for (const d of o.diry) {
      const c = XY(sh(d.c)), R = d.r * m, txt = 'Ø ' + f(2 * d.r, 1);
      if (R > 6) { T(c[0], c[1] + 1, txt, 2.6, 'c'); L([[c[0] - R * 0.7, c[1] + R * 0.7], [c[0] + R * 0.7, c[1] - R * 0.7]], 0.12); }
      else { const A = [c[0] - R * 0.8, c[1] - R * 0.6]; L([A, [X(b[0]) - 3, A[1] - 2]], 0.15); T(X(b[0]) - 3.5, A[1] - 1.1, txt, 2.4, 'r'); }
    }
    let yPosl = -Infinity;
    // řada na patce má jeden popisek vpravo (čáry vlevo by šly přes celý díl)
    const patka = o.male.filter(d => d.druh === 'patka').sort((u, v) => v.c[0] - u.c[0]);
    if (patka.length) {
      const d = patka[0], c = XY(sh(d.c)), R = d.r * m, xB = X(b[2]) + 3;
      L([[c[0] + R * Math.cos(0.4), c[1] + R * Math.sin(0.4)], [xB, c[1] + 3]], 0.15);
      T(xB + 0.5, c[1] + 3.9, skupinyMale(patka).join(', '), 2.2);
    }
    for (const d of o.male.filter(x => x.druh !== 'patka').sort((u, v) => v.c[1] - u.c[1])) {
      const c = XY(sh(d.c)), R = d.r * m;
      const A = [c[0] + R * Math.cos(2.6), c[1] - R * Math.sin(2.6)];
      let yB = A[1] - 2; if (yB < yPosl + 3.4) yB = yPosl + 3.4; yPosl = yB;
      L([A, [X(b[0]) - 3, yB]], 0.15);
      T(X(b[0]) - 3.5, yB + 0.9, 'Ø ' + f(2 * d.r, 1), 2.2, 'r');
    }
    // celkové kóty
    kotaH(X(b[0]), X(b[2]), Y(b[1]) + 8, Y(b[1]), f(b[2] - b[0], 1));
    kotaV(Y(b[3]), Y(b[1]), X(b[0]) - 15, X(b[0]), f(b[3] - b[1], 1));
    T(x0p, Y(b[1]) + 16, `Měřítko ${nazevM(m)} · rozměry v mm · délka patky podél spodku ${f(o.delkaPatky, 1)} mm`, 2.4);
    // řez deskou
    {
      const sx = 160, sy = y0p + 6, Tm = p.deska.tloustka * Math.max(m, 1.5) , hh = 40;
      const Wd = p.pata.sirka > p.deska.tloustka + 0.5 ? p.pata.sirka * Math.max(m, 1.5) : 0;
      L([[sx, sy], [sx + Tm, sy], [sx + Tm, sy + hh], [sx, sy + hh]], 0.3, true);
      for (let k = 2; k < hh + Tm; k += 2.5) L([[sx + Math.max(0, k - hh), sy + Math.min(hh, k)], [sx + Math.min(Tm, k), sy + Math.max(0, k - Tm)]], 0.1);
      if (Wd) { L([[sx, sy + hh], [sx + Wd, sy + hh], [sx + Wd, sy + hh + 14], [sx, sy + hh + 14]], 0.3, true); T(sx + Wd + 2, sy + hh + 9, `W ${f(p.pata.sirka)}`, 2.3); }
      kotaH(sx, sx + Tm, sy - 4, sy, 'T ' + f(p.deska.tloustka));
      T(sx, sy + hh + (Wd ? 20 : 5), 'Řez deskou', 2.4);
    }
    // tabulka vpravo
    let y = OK + 70;
    T(196, y, 'Rozměry', 3.2); y += 1.5;
    for (const [a, c] of rozmery(p, o)) { y += 4.4; T(198, y, a, 2.2, 'l', 0, 30); T(285, y, c, 2.2, 'r', 0, 36); L([[196, y + 1.2], [287, y + 1.2]], 0.12); }
    if (meta.material) { y += 4.4; T(198, y, 'Materiál', 2.2); T(285, y, meta.material, 2.2, 'r'); }
    if (meta.hmotnost) { y += 4.4; T(198, y, 'Hmotnost držáku', 2.2); T(285, y, `≈ ${f(meta.hmotnost, 1)} g`, 2.2, 'r'); }
    y += 7;
    T(196, y, 'Kusovník', 3.2); y += 1.5;
    const vse = meta.kusovnik || [], mist = Math.max(0, Math.floor((H0 - OK - 26 - y) / 6.8));
    const kus = vse.length > mist ? vse.slice(0, Math.max(0, mist - 1)).concat([[`… a dalších ${vse.length - mist + 1} položek (kusovník na stránce)`, '', '']]) : vse;
    for (const [n, ks, pz] of kus) { y += 4.4; if (ks !== '') T(203, y, `${ks}×`, 2.4, 'r'); T(205, y, n, 2.1, 'l', 0, 40); if (pz) T(285, y + 2.6, pz, 1.8, 'r', 0, 56); L([[196, y + 3.6], [287, y + 3.6]], 0.12); y += 2.4; }

    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 110, ry = H0 - OK - 20;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Držák telefonu na prsty', 3.4, 'l', 0, 34);
    T(rx + 2, ry + 15.5, 'Držák telefonu na prsty', 2.5);
    T(rx + 68, ry + 7, meta.datum || '', 2.5);
    T(rx + 68, ry + 15.5, 'rozměry v mm · list 1/1', 2.4);
    const kx = OK + 4, ky = H0 - OK - 4, ref = 20, dl = ref * m;
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(ref, 0)} mm na dílu (kontrola měřítka)`, 2.3);
    T(OK + 2, H0 - OK - 9, 'Tiskem neověřeno – vyzkoušejte kalibrační kroužky a měrku telefonu.', 2.2);
    return { W: W0, H: H0, meritko: nazevM(m), m, prvky };
  }

  /* ---------------- papírová šablona 1 : 1 ---------------- */
  /** Část úsečky a–b uvnitř obdélníku o = [x0, y0, x1, y1] (Liang–Barsky) nebo null. */
  function orizniUsecku(a, b, o) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - o[0]], [dx, o[2] - a[0]], [-dy, a[1] - o[1]], [dy, o[3] - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
  }
  /** Lomená čára (z = uzavřená) oříznutá obdélníkem → seznam lomených čar. */
  function orizniCaru(b, z, o) {
    const out = []; let ted = null;
    for (let i = 0; i < b.length - (z ? 0 : 1); i++) {
      const s = orizniUsecku(b[i], b[(i + 1) % b.length], o);
      if (!s) { ted = null; continue; }
      if (ted && Math.hypot(ted[ted.length - 1][0] - s[0][0], ted[ted.length - 1][1] - s[0][1]) < 1e-6) ted.push(s[1]);
      else { ted = [s[0], s[1]]; out.push(ted); }
    }
    return out;
  }
  /** Šablona ve skutečné velikosti na A4: obrys k vystřižení, telefon čárkovaně, úsečka na ověření měřítka.
      Vejde-li se díl, je na jednom listu (na výšku nebo na šířku), jinak na víc listech s překryvem 10 mm. → [stránka {W, H, prvky}] */
  function sablona(p, o, meta = {}) {
    const [dx, dy] = o.posun, sh = q => [q[0] + dx, q[1] + dy], tel = o.telefon, A = K.nastroje2D;
    let polys = meta.profil;
    if (!polys || !polys.length) polys = [o.obrys.map(sh), ...o.kruhy.map(k => k.body.map(sh)), ...(o.ousko ? [o.ousko.body.map(sh)] : []), ...(o.operka && o.operka.body ? [o.operka.body.map(sh)] : []), ...o.diry.concat(o.male, o.odlehceni).map(d => d.body.map(sh))];
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pl of polys) for (const q of pl) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    const w = b[2] - b[0], h = b[3] - b[1], OKR = 12, HL = 32, PA = 24, PREKRYV = 10;
    const formaty = [[210, 297], [297, 210]].map(([W, H]) => {
      const uw = W - 2 * OKR, uh = H - HL - PA, n = (x, u) => (x <= u ? 1 : Math.ceil((x - PREKRYV) / (u - PREKRYV)));
      return { W, H, uw, uh, nx: n(w, uw), ny: n(h, uh) };
    });
    const F = formaty[1].nx * formaty[1].ny < formaty[0].nx * formaty[0].ny ? formaty[1] : formaty[0], listu = F.nx * F.ny;
    const telefon = [tel.P, A.pridej(tel.P, tel.nv, tel.t), A.pridej(A.pridej(tel.P, tel.nv, tel.t), tel.uv, tel.L), A.pridej(tel.P, tel.uv, tel.L)].map(sh);
    const stranky = [];
    for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) {
      const prvky = [], L = (c, s = 0.35, z = false, d) => prvky.push({ t: 'l', b: c, s, z, d });
      const T = (x, y, txt, v = 2.8, a = 'l') => prvky.push({ t: 'txt', x, y, h: v, txt: t(String(txt)), a, u: 0 });
      // levý horní roh kresby v souřadnicích profilu (jeden list = díl u levého dolního rohu, ať je místo na telefon)
      const x0 = F.nx > 1 ? b[0] + i * (F.uw - PREKRYV) : b[0] - Math.min(12, (F.uw - w) / 2), y1 = F.ny > 1 ? b[3] - j * (F.uh - PREKRYV) : b[1] + F.uh - Math.min(4, (F.uh - h) / 2);
      const XY = q => [OKR + q[0] - x0, HL + y1 - q[1]], ram = [OKR, HL, OKR + F.uw, HL + F.uh];
      for (const c of orizniCaru(telefon.map(XY), true, ram)) L(c, 0.25, false, 'c');
      for (const pl of polys) if (pl.length > 2) for (const c of orizniCaru(pl.map(XY), true, ram)) L(c, 0.35);
      const D = K.prumery(p);
      o.diry.forEach((d, k) => { const c = XY(sh(d.c)); if (c[0] > ram[0] + 8 && c[0] < ram[2] - 8 && c[1] > ram[1] + 3 && c[1] < ram[3] - 3) T(c[0], c[1] + 1, `Ø ${f(D[k], 1)}`, 3, 'c'); });
      T(OKR, 14, p.nazev || 'Držák telefonu na prsty', 4.6);
      T(F.W - OKR, 14, listu > 1 ? `Šablona 1 : 1 · list ${j * F.nx + i + 1} z ${listu}` : 'Šablona 1 : 1', 3.2, 'r');
      T(OKR, 20, 'Tiskněte na 100 % (skutečná velikost, bez přizpůsobení stránce).', 2.8);
      T(OKR, 24.5, `Nalepte na karton, vystřihněte po plné čáře a vystřihněte i otvory. Díl má být tlustý ${f(p.deska.tloustka, 1)} mm.`, 2.8);
      T(OKR, 29, 'Navlékněte na prsty a bok telefonu přiložte k čárkovanému obrysu.', 2.8);
      if (listu > 1) {
        L([[ram[0], ram[1]], [ram[2], ram[1]], [ram[2], ram[3]], [ram[0], ram[3]]], 0.12, true, 'c');
        for (const x of [i ? ram[0] + PREKRYV : null, i < F.nx - 1 ? ram[2] - PREKRYV : null]) if (x !== null) L([[x, ram[1]], [x, ram[3]]], 0.12, false, 'c');
        for (const y of [j ? ram[1] + PREKRYV : null, j < F.ny - 1 ? ram[3] - PREKRYV : null]) if (y !== null) L([[ram[0], y], [ram[2], y]], 0.12, false, 'c');
        T(OKR, F.H - 6, 'Listy slepte tak, aby se kryl pruh 10 mm mezi čárkovanými čarami.', 2.4);
      }
      const ky = F.H - 14;
      L([[OKR, ky], [OKR + 100, ky]], 0.35);
      for (let k = 0; k <= 10; k++) L([[OKR + 10 * k, ky], [OKR + 10 * k, ky - (k % 5 ? 1.5 : 3)]], 0.25);
      T(OKR + 103, ky, 'musí měřit přesně 100 mm', 2.8);
      stranky.push({ W: F.W, H: F.H, prvky });
    }
    return stranky;
  }

  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 0.6)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${dash(e.d, e.s)}/>`;
      else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="#000"${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/·/g, '-').replace(/≈/g, '~').replace(/…/g, '...').replace(/α/g, 'alfa').replace(/γ/g, 'gama');
  /** v = výkres, nebo pole stránek (šablona). */
  function pdf(jsPDF, v, opt = {}) {
    const listy = Array.isArray(v) ? v : [v], orientace = l => (l.W > l.H ? 'l' : 'p');
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: orientace(listy[0]) });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Držák telefonu na prsty – výkres' });
    if (Array.isArray(v)) doc.viewerPreferences && doc.viewerPreferences({ PrintScaling: 'None' });   // tisk bez zmenšení
    for (const [ci, list] of listy.entries()) {
    if (ci) doc.addPage('a4', orientace(list));
    if (ci && uni) doc.setFont('LS', 'normal');
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of list.prvky) {
      if (e.t === 'txt') {
        const s = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * Math.PI / 180;
        doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
        continue;
      }
      doc.setLineWidth(e.s);
      if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0);
      if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
      else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
    }
    return doc;
  }
  const API = { vykres, sablona, orizniCaru, svg, pdf, rozmery };
  if (uzel) module.exports = API; else window.DRZP_VYK = API;
})();
