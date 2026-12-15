/* Kolíčky – technický výkres A4 naležato (bez DOM, běží i v node).
   List 1 – kolíček: bokorys sestavy (ramena barevně, pružina, otvory, osy) s kótami od špičky, řetězem tlouštěk a odkazy,
   pohled shora (šířka, oka kloubu, skryté otvory), otevřený kolíček s úhlem a otevřením čelistí, parametry, kusovník, razítko.
   List 2 – zvolená pružina podle druhu: zkrutná (čelní pohled s úhly nohou volně / po montáži / otevřeno, bokorys cívky),
   tlačná (volná / sestavená / na doraz), U sponka, pásek, gumička, váleček z TPU, tištěné pružiny (detail v rameni);
   kóty, tabulka rozměrů a mechaniky.
   listy(p, o, m, meta) → [{W, H, prvky, nazev}]; m = {rezy, duchove} z KOLICKY_GEOM.postav; meta = {datum, dily: [{nazev, ks, gramy}]}
   svg(list) → text SVG v mm; pdf(jsPDF, listy, {pismo, nazev}) → dokument jsPDF (vzor klinek_mobil/vykres.js).
   Prvky: {t:'l', b, s, z, d, c} čára (d: 'c' čárkovaná, 'o' čerchovaná), {t:'p', polys, f} výplň (sudá-lichá), {t:'txt', x, y, h, txt, a, u, c, tl}. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.KOLICKY;
  const RAD = Math.PI / 180;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10, PRAVY = 214;           // rámeček, levý okraj pravého sloupce (tabulky a razítko)
  const MERITKA = [10, 8, 6, 5, 4, 3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const BARVY = { horni: '#d6e3f5', dolni: '#e8eff9', pruzina: '#d3eed9', kov: '#c9ced6', drat: '#4f5964', guma: '#3d3d3d', popis: '#555555', mez: '#b00020' };
  const sirkaTextu = (s, h) => String(s).length * h * 0.52;

  /* ---------- kreslicí prostředky jednoho listu ---------- */
  function novyList(nazev) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d, c) => { if (b.length > 1) prvky.push({ t: 'l', b, s, z, d, c }); };
    const P = (polys, fill) => { if (polys.length) prvky.push({ t: 'p', polys, f: fill }); };
    const T = (x, y, txt, h = 2.6, a = 'l', u = 0, extra = {}) => {
      let s = t(String(txt));
      if (extra.max && s.length > extra.max) s = s.slice(0, extra.max - 1) + '…';
      prvky.push(Object.assign({ t: 'txt', x, y, h, txt: s, a, u }, extra.c ? { c: extra.c } : {}, extra.tl ? { tl: true } : {}));
    };
    const sipka = (Q, ux, uy, del = 2.4, pol = 0.55) => P([[Q, [Q[0] + ux * del - uy * pol, Q[1] + uy * del + ux * pol], [Q[0] + ux * del + uy * pol, Q[1] + uy * del - ux * pol]]], '#000');
    /** Délková kóta mezi body výkresu P1, P2; od = odsazení kótovací čáry kolmo (kladně vlevo od směru P1→P2). */
    const kota = (P1, P2, od, txt, opt = {}) => {
      const dx = P2[0] - P1[0], dy = P2[1] - P1[1], l = Math.hypot(dx, dy);
      if (l < 0.25) return;
      const ux = dx / l, uy = dy / l, nx = uy, ny = -ux, sg = Math.sign(od) || 1;
      const A = [P1[0] + nx * od, P1[1] + ny * od], B = [P2[0] + nx * od, P2[1] + ny * od];
      if (Math.abs(od) > 0.4) {
        L([[P1[0] + nx * sg * 0.8, P1[1] + ny * sg * 0.8], [A[0] + nx * sg * 1.6, A[1] + ny * sg * 1.6]], 0.18);
        L([[P2[0] + nx * sg * 0.8, P2[1] + ny * sg * 0.8], [B[0] + nx * sg * 1.6, B[1] + ny * sg * 1.6]], 0.18);
      }
      const h = opt.h || 2.5, sTxt = t(String(txt)), wTxt = sirkaTextu(sTxt, h), venku = l < Math.max(5.5, wTxt + 1.5);
      if (venku) {
        // krátká kóta: šipky zvenku a text za koncem
        L([[A[0] - ux * 4, A[1] - uy * 4], [B[0] + ux * 4, B[1] + uy * 4]], 0.18);
        sipka(A, -ux, -uy); sipka(B, ux, uy);
      } else { L([A, B], 0.18); sipka(A, ux, uy); sipka(B, -ux, -uy); }
      let uhel = Math.atan2(-uy, ux) / RAD;
      let obr = false;
      if (uhel > 90.5 || uhel <= -89.5) { uhel += 180; obr = true; }
      if (uhel > 180) uhel -= 360;
      const ur = uhel * RAD, nah = [-Math.sin(ur), -Math.cos(ur)];
      let Mq = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], zar = 'c';
      if (venku && opt.bok) {
        // krátká kóta v řetězu: text vodorovně vedle kótovací čáry (jinak by se texty sousedních kót překryly)
        T((A[0] + B[0]) / 2 + 1.6, (A[1] + B[1]) / 2 + h * 0.36, sTxt, h, 'l');
        return;
      }
      if (venku) {
        const kon = opt.textPred ? (obr ? B : A) : (obr ? A : B), sm = opt.textPred ? (obr ? 1 : -1) : (obr ? -1 : 1);
        Mq = [kon[0] + sm * ux * 5, kon[1] + sm * uy * 5];
        zar = (sm > 0) !== obr ? 'l' : 'r';
        if (opt.textPred) zar = (sm > 0) !== obr ? 'l' : 'r';
      }
      T(Mq[0] + nah[0] * 0.9, Mq[1] + nah[1] * 0.9, sTxt, h, zar, uhel);
    };
    /** Úhlová kóta: oblouk se středem C (výkres), poloměr r, od úhlu a0 do a1 (rad, matematicky – y nahoru). */
    const kotaUhlu = (C, r, a0, a1, txt, opt = {}) => {
      if (a1 < a0) [a0, a1] = [a1, a0];
      const b = [], n = Math.max(8, Math.ceil((a1 - a0) / RAD / 4));
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; b.push([C[0] + r * Math.cos(a), C[1] - r * Math.sin(a)]); }
      L(b, 0.18, false, opt.d);
      if ((a1 - a0) * r > 6) {
        sipka(b[0], -Math.sin(a0), -Math.cos(a0)); sipka(b[n], Math.sin(a1), Math.cos(a1));
      }
      if (opt.ramena) for (const a of [a0, a1]) L([[C[0] + (r - 2) * Math.cos(a) * 0, C[1]], [C[0] + (r + 1.5) * Math.cos(a), C[1] - (r + 1.5) * Math.sin(a)]], 0.18);
      const am = opt.a != null ? opt.a : (a0 + a1) / 2, rr = r + (opt.rt || 2.2);
      const Q = [C[0] + rr * Math.cos(am), C[1] - rr * Math.sin(am)];
      T(Q[0], Q[1] + 1, txt, opt.h || 2.5, Math.cos(am) > 0.3 ? 'l' : Math.cos(am) < -0.3 ? 'r' : 'c', 0, opt.c ? { c: opt.c } : {});
    };
    /** Odkaz: tečka na prvku Q, lomená čára k bodu S a polička s textem (vpravo nebo vlevo podle směru). */
    const odkaz = (Q, S, txt, opt = {}) => {
      const h = opt.h || 2.5, w = sirkaTextu(t(String(txt)), h) + 1.5, vlevo = opt.vlevo != null ? opt.vlevo : S[0] < Q[0];
      const konec = [S[0] + (vlevo ? -w : w), S[1]];
      L([Q, S, konec], 0.18);
      P([kruh(Q, 0.45, 8)], '#000');
      T(vlevo ? konec[0] + 0.5 : S[0] + 0.7, S[1] - 0.8, txt, h, 'l');
    };
    /** Středové čáry: kříž v bodě C (výkres) o poloměru r. */
    const kriz = (C, r) => { L([[C[0] - r - 1.5, C[1]], [C[0] + r + 1.5, C[1]]], 0.18, false, 'o'); L([[C[0], C[1] - r - 1.5], [C[0], C[1] + r + 1.5]], 0.18, false, 'o'); };
    return { nazev, prvky, L, P, T, kota, kotaUhlu, odkaz, kriz, sipka };
  }
  const kruh = (C, r, n = 48) => Array.from({ length: n }, (_, i) => [C[0] + r * Math.cos(2 * Math.PI * i / n), C[1] + r * Math.sin(2 * Math.PI * i / n)]);
  const mez = polys => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const P of polys) for (const q of P) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
    return b;
  };
  const otoc = (q, C, a) => { const c = Math.cos(a), s = Math.sin(a), x = q[0] - C[0], y = q[1] - C[1]; return [C[0] + x * c - y * s, C[1] + x * s + y * c]; };
  /** Zobrazení pohledu: model (x vpravo, y nahoru, mm) → výkres (mm, y dolů). */
  const pohled = (s, ox, oy) => { const V = q => [ox + q[0] * s, oy - q[1] * s]; V.s = s; V.ox = ox; V.oy = oy; return V; };
  /** Ořízne úsečku obdélníkem [x0, y0, x1, y1] (Liang–Barsky) – okolí pružiny na detailu. */
  function orez(a, b, R) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - R[0]], [dx, R[2] - a[0]], [-dy, a[1] - R[1]], [dy, R[3] - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
  }

  /* ---------- společné: rámeček, záhlaví, tabulky, razítko ---------- */
  function ramecek(V, nadpis, podnadpis) {
    V.L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    V.T(OK + 5, OK + 8, nadpis, 5.2, 'l', 0, { tl: true });
    V.T(OK + 5, OK + 13.5, podnadpis, 2.8, 'l', 0, { c: BARVY.popis, max: 105 });
  }
  /** Tabulka v pravém sloupci; vrací y pod ní. radky = [[popis, hodnota]] nebo [[ks, název, pozn.]] (tri). */
  function tabulka(V, y, titulek, radky, opt = {}) {
    const x0 = PRAVY, x1 = W0 - OK - 3, h = opt.h || 2.35, rv = opt.rv || 3.85;
    V.T(x0, y, titulek, 3.1, 'l', 0, { tl: true });
    y += 1.6;
    V.L([[x0, y], [x1, y]], 0.35);
    for (const r of radky) {
      y += rv;
      if (typeof r[2] === 'string') {
        V.T(x0 + 1, y - 0.9, r[0], h, 'l');
        const max = Math.floor((x1 - x0 - 8) / (h * 0.52)), txt = t(String(r[1]));
        if (txt.length > max) {
          let i = txt.lastIndexOf(' ', max); if (i < max * 0.5) i = max;
          V.T(x0 + 7, y - 0.9, txt.slice(0, i).trim(), h, 'l');
          y += rv - 0.6;
          V.T(x0 + 7, y - 0.9, txt.slice(i).trim(), h, 'l', 0, { max });
        } else V.T(x0 + 7, y - 0.9, txt, h, 'l');
      } else {
        V.T(x0 + 0.5, y - 0.9, r[0], h, 'l', 0, { c: BARVY.popis, max: 30 });
        V.T(x1 - 0.5, y - 0.9, r[1], h, 'r', 0, r[2] ? { c: BARVY.mez } : {});
      }
      V.L([[x0, y], [x1, y]], 0.12);
    }
    return y + 5.5;
  }
  function razitko(V, meta, p, list, pocet, meritko, druhVykresu) {
    const x0 = PRAVY, x1 = W0 - OK, y0 = H0 - OK - 29, y1 = H0 - OK;
    V.L([[x0 - 3, y0], [x1, y0], [x1, y1], [x0 - 3, y1]], 0.5, true);
    for (const y of [y0 + 11, y0 + 18.5]) V.L([[x0 - 3, y], [x1, y]], 0.25);
    const xs = x0 + 30, xs2 = x0 + 52;
    V.L([[xs, y0 + 11], [xs, y1]], 0.25); V.L([[xs2, y0 + 11], [xs2, y1]], 0.25);
    V.T(x0 - 1, y0 + 4.6, p.nazev || 'Kolíček', 3.6, 'l', 0, { tl: true, max: 34 });
    V.T(x0 - 1, y0 + 9, druhVykresu, 2.5, 'l', 0, { c: BARVY.popis, max: 52 });
    const pole = (x, y, popis, hod) => { V.T(x + 1, y + 2.6, popis, 1.9, 'l', 0, { c: BARVY.popis }); V.T(x + 1, y + 6.2, hod, 2.6, 'l', 0, { max: 18 }); };
    pole(x0 - 3, y0 + 11, 'Měřítko', meritko);
    pole(xs, y0 + 11, 'List', `${list} / ${pocet}`);
    pole(xs2, y0 + 11, 'Datum', meta.datum || '');
    pole(x0 - 3, y0 + 18.5, 'Materiál', K.MATERIALY[p.tisk.material].nazev);
    pole(xs, y0 + 18.5, 'Rozměry', 'mm');
    pole(xs2, y0 + 18.5, 'Generátor', 'Kolíčky');
    return y0;
  }
  /** Kontrolní úsečka 50 mm vlevo dole – ověří, že se tisklo v měřítku 100 %. */
  function kontrolniUsecka(V) {
    const x = OK + 5, y = H0 - OK - 5;
    V.L([[x, y], [x + 50, y]], 0.35);
    for (let i = 0; i <= 10; i++) V.L([[x + 5 * i, y - (i % 5 ? 1.2 : 2.4)], [x + 5 * i, y]], 0.2);
    V.T(x + 53, y + 0.9, 'kontrolní úsečka 50 mm – tiskněte bez přizpůsobení stránce', 2.3, 'l', 0, { c: BARVY.popis });
  }
  /** Nejvhodnější měřítko z řady: obsah w × h (mm modelu) se vejde do okna ww × wh. */
  const meritkoPro = (w, h, ww, wh, max = 5) => MERITKA.find(m => m <= max && w * m <= ww && h * m <= wh) || MERITKA[MERITKA.length - 1];

  /* ---------- kreslení kolíčku do pohledu ---------- */
  function kresliRamena(V, X, rezy, opt = {}) {
    const tr = opt.tr || {};
    const pol = (polys, jm) => polys.map(P => P.map(q => X(tr[jm] ? tr[jm](q) : q)));
    const H = pol(rezy.horni, 'horni'), D = pol(rezy.dolni, 'dolni');
    V.P(D, BARVY.dolni); V.P(H, BARVY.horni);
    if (!opt.bezPruziny) for (const x of rezy.dalsi) {
      const Pp = pol(x.polygony, x.druh === 'horni' || x.druh === 'dolni' ? x.druh : 'pruzina');
      V.P(Pp, x.druh === 'kov' ? BARVY.kov : x.druh === 'pruzina' ? BARVY.pruzina : BARVY[x.druh] || BARVY.horni);
      for (const q of Pp) V.L(q, 0.35, true);
    }
    for (const q of [...D, ...H]) V.L(q, 0.5, true);
  }
  function kresliDuchy(V, X, duchove, opt = {}) {
    for (const du of duchove) {
      if (du.druh !== 'kov' && du.druh !== 'guma') continue;
      if (opt.jen && !opt.jen(du)) continue;
      const tr = opt.tr && opt.tr[du.otoc];
      const b = du.body.map(q => X(tr ? tr(q) : q));
      const sir = Math.max(0.35, 2 * du.r * X.s);
      V.L(b, sir, !!du.uzavrena, undefined, du.druh === 'guma' ? BARVY.guma : BARVY.drat);
    }
  }

  /** Úhloměr 1 : 1 se středem C (výkres), poloměr R, 0…maxU stupňů; po paprsku 0° stupnice v mm od středu,
      čárkovaný kroužek = cívka Ø De, červeně úhel volny (rad, nepovinný). */
  function kresliUhlomer(V, C, R, maxU, De, volny) {
    for (let a = 0; a <= maxU; a += 1) {
      const ar = a * RAD, del = a % 10 === 0 ? 5 : a % 5 === 0 ? 3.2 : 1.6;
      V.L([[C[0] + (R - del) * Math.cos(ar), C[1] - (R - del) * Math.sin(ar)], [C[0] + R * Math.cos(ar), C[1] - R * Math.sin(ar)]], a % 10 === 0 ? 0.3 : 0.15);
      if (a % 10 === 0) {
        V.L([[C[0] + 3 * Math.cos(ar), C[1] - 3 * Math.sin(ar)], [C[0] + (R - 5) * Math.cos(ar), C[1] - (R - 5) * Math.sin(ar)]], 0.13, false, a ? 'c' : undefined, a ? '#9a9a9a' : '#000000');
        const ca = Math.cos(ar);
        V.T(C[0] + (R + 2.6) * ca, C[1] - (R + 2.6) * Math.sin(ar) + 0.9, `${a}°`, 2.1, ca > 0.5 ? 'l' : ca < -0.5 ? 'r' : 'c');
      }
    }
    const b = []; for (let a = 0; a <= maxU; a += 2) b.push([C[0] + R * Math.cos(a * RAD), C[1] - R * Math.sin(a * RAD)]);
    V.L(b, 0.3);
    // stupnice délky po 0°: od středu cívky (délka nohy se zadává od středu)
    for (let mm = Math.ceil(De / 2); mm <= R - 7; mm++) V.L([[C[0] + mm, C[1]], [C[0] + mm, C[1] + (mm % 10 === 0 ? 2.6 : mm % 5 === 0 ? 1.8 : 1)]], 0.15);
    for (let mm = 10; mm <= R - 7; mm += 10) V.T(C[0] + mm, C[1] + 5, String(mm), 2, 'c');
    V.kriz(C, Math.max(2, De / 2));
    if (De > 0) V.L(kruh(C, De / 2, 40), 0.2, true, 'c');
    if (volny != null) V.L([[C[0] + R * Math.cos(volny), C[1] - R * Math.sin(volny)], C], 0.25, false, 'c', BARVY.mez);
  }

  /** Měřicí list 1 : 1 pro pružinu, kterou máte na stole: velký úhloměr nohou, stupnice, kroužky průměrů cívky a drátu, postup měření. */
  function mericiList(meta = {}) {
    const V = novyList('mereni');
    ramecek(V, t('Měřicí list pružiny 1 : 1'), t('Vytiskněte v měřítku 100 % (bez přizpůsobení stránce) a ověřte kontrolní úsečku 50 mm.'));
    const C = [OK + 50, 156], R = 86;
    V.T(OK + 5, OK + 22, t('Úhloměr – volný úhel a délka nohou zkrutné pružiny'), 2.8, 'l', 0, { tl: true });
    kresliUhlomer(V, C, R, 120, 0);
    for (const r of [5, 10, 15]) V.L(kruh(C, r / 2, 32), 0.15, true, 'c', '#9a9a9a');
    // kroužky na průměr cívky (pružinu položte cívkou na kroužek – vnější Ø = kroužek, který právě obepíná)
    const x0 = 158, y0 = OK + 28;
    V.T(x0 - 4, OK + 22, t('Kroužky – vnější průměr cívky (cívka je právě tak velká jako kroužek)'), 2.8, 'l', 0, { tl: true });
    let x = x0, y = y0;
    for (let D = 3; D <= 12 + 1e-9; D += 0.5) {
      if (x + D > W0 - OK - 4) { x = x0; y += 17; }
      const Cc = [x + D / 2, y + 6];
      V.L(kruh(Cc, D / 2, 48), 0.18, true);
      V.T(Cc[0], y + 15.5 - 2, f(D, 1), 1.9, 'c');
      x += Math.max(D, 6) + 3.2;
    }
    // měrka drátu: štěrbiny dané šířky
    const yS = y + 30;
    V.T(x0 - 4, yS - 5, t('Štěrbiny – průměr drátu (drát projde nejužší, do které se vejde)'), 2.4, 'l', 0, { tl: true });
    let xs = x0;
    for (const w of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2]) {
      V.L([[xs, yS], [xs, yS + 12]], 0.15); V.L([[xs + w, yS], [xs + w, yS + 12]], 0.15);
      V.T(xs + w / 2, yS + 15, f(w, 1), 1.8, 'c');
      xs += 7.5;
    }
    V.T(x0 - 4, yS + 20, t('(posuvka je přesnější – štěrbiny jen pro hrubý odhad)'), 2.1, 'l', 0, { c: BARVY.popis });
    // postup
    const pokyny = [
      [t('Zkrutná pružina (z kolíčku)'), t('drát Ø a vnější Ø cívky posuvkou, spočítejte závity; cívku na kříž, jednu nohu na 0° – druhá ukáže volný úhel, stupnice na 0° délku nohy od středu.')],
      [t('Tlačná pružina'), t('drát Ø, vnější Ø a volnou délku posuvkou; činné závity = všechny bez dosednutých na koncích.')],
      [t('Pásek pružinové oceli'), t('tloušťku mikrometrem nebo posuvkou, šířku a celkovou délku pravítkem.')],
      [t('O‑kroužek / gumička'), t('vnitřní průměr a tloušťku průřezu; u gumičky naplocho: vnitřní Ø ≈ délka naplocho × 0,64.')],
      [t('Pružinový drát'), t('jen průměr drátu – délku a ohyb navrhne stránka.')],
    ];
    let yP = yS + 30;
    V.T(x0 - 4, yP, t('Co změřit'), 2.8, 'l', 0, { tl: true });
    for (const [a, b] of pokyny) {
      yP += 5;
      V.T(x0 - 4, yP, a, 2.3, 'l', 0, { tl: true });
      const slova = b.split(' '); let r = '';
      for (const w of slova) { if ((r + ' ' + w).length > 92) { yP += 3.4; V.T(x0, yP, r, 2.2, 'l', 0, { c: BARVY.popis }); r = w; } else r = r ? r + ' ' + w : w; }
      if (r) { yP += 3.4; V.T(x0, yP, r, 2.2, 'l', 0, { c: BARVY.popis }); }
    }
    void meta;
    kontrolniUsecka(V);
    return { W: W0, H: H0, prvky: V.prvky, nazev: 'mereni' };
  }

  /* ========== LIST 1: kolíček ========== */
  function listKolicek(p, o, m, meta) {
    const V = novyList('kolicek'), mech = o.mech, rezy = m.rezy;
    ramecek(V, t('Kolíček na prádlo – výkres sestavy'), `${p.nazev || t('Kolíček')} · ${K.popis(p)}`);
    const ramena = [...rezy.horni, ...rezy.dolni], bA = mez(ramena), bV = mez([...ramena, ...rezy.dalsi.flatMap(d => d.polygony)]);
    // duchové (drát, gumička) mohou přečnívat ramena – patří do rozsahu bokorysu
    for (const du of m.duchove) if (du.druh === 'kov' || du.druh === 'guma') for (const q of du.body) { bV[0] = Math.min(bV[0], q[0] - du.r); bV[2] = Math.max(bV[2], q[0] + du.r); bV[1] = Math.min(bV[1], q[1] - du.r); bV[3] = Math.max(bV[3], q[1] + du.r); }
    const sirka = bV[2] - bV[0], vyska = bV[3] - bV[1];
    // otevřený kolíček: ramena natočená kolem osy o ±θ/2
    // přesmyknutý kolíček se otevírá kolem osy v oblouku za koncem rukojetí
    const prm = o.presmyk && !o.presmyk.chybi ? o.presmyk : null;
    const th = Math.max(0, mech.thetaMax || 0), C0 = [prm ? prm.xOsa : o.xp, 0];
    const trO = { horni: q => otoc(q, C0, th / 2), dolni: q => otoc(q, C0, -th / 2), stred: q => q };
    const bO = mez([...rezy.horni.map(P => P.map(trO.horni)), ...rezy.dolni.map(P => P.map(trO.dolni))]);
    // měřítka: bokorys + pohled shora nad sebou, otevřený pod nimi menší
    const okno = [OK + 14, PRAVY - 8], wOkna = okno[1] - okno[0] - 26;
    // počet řad kót pod bokorysem (stejně jako níže)
    const nRad = (o.snura ? 1 : 0) + (o.snura2 ? 1 : 0) + 2 + (o.otvor ? o.otvor.filter(ot => !ot.chybi && ot.s < 0).length : 0) + (bV[2] > o.L + 0.5 ? 1 : 0) + (bV[0] < -0.3 ? 1 : 0);
    let s = 0.25, sO = 0.25;
    for (const kand of MERITKA) {
      if (sirka * kand > wOkna) continue;
      const zbyva = H0 - OK - 14 - (OK + 34 + vyska * kand + 7 + nRad * 6.2 + 13 + o.W * kand + 18);
      const ko = MERITKA.find(x => x <= kand * 0.8 && (bO[3] - bO[1]) * x <= zbyva && (bO[2] - bO[0]) * x <= wOkna - 40);
      if (ko && ko >= kand * 0.35) { s = kand; sO = ko; break; }
    }
    const x0v = okno[0] + 14 + (wOkna - sirka * s) / 2 - bV[0] * s;
    let yTop = OK + 34;                                            // horní hrana bokorysu (nad ní odkazy a kóty)
    const X = pohled(s, x0v, yTop + bV[3] * s);
    const nadpisB = `${t('Bokorys – zavřený')} (M ${nazevM(s)})`;
    V.T(okno[0] - 6, OK + 21, nadpisB, 2.8, 'l', 0, { tl: true });

    // --- bokorys: osy, ramena, pružina, otvory
    V.L([X([bV[0] - 4 / s, 0]), X([bV[2] + 4 / s, 0])], 0.18, false, 'o');
    kresliRamena(V, X, rezy);
    kresliDuchy(V, X, m.duchove);
    const rOsa = o.kloub ? o.kloub.rDiraU : o.zarez ? o.zarez.r : o.oko ? o.oko.R : 1.5;
    if (!prm) V.kriz(X([o.xp, 0]), rOsa * s);
    for (const sn of [o.snura, o.snura2]) if (sn) V.kriz(X([sn.x, 0]), sn.r * s);
    if (o.otvor) for (const ot of o.otvor) if (!ot.chybi) V.kriz(X([ot.x, ot.s * ot.y]), ot.r * s);
    if (o.hacek && !o.hacek.chybi && o.hacek.C) V.kriz(X(o.hacek.C), (o.hacek.rIn || 2) * s);

    // --- kóty pod bokorysem: od špičky (x = 0)
    const yDole = X([0, bV[1]])[1], radek = 6.2;
    const pod = [];
    if (o.snura) pod.push([o.snura.x, `${f(o.snura.x)}`]);
    if (o.snura2) pod.push([o.snura2.x, `${f(o.snura2.x)}`]);
    pod.push([o.xp, `${f(o.xp)}`]);
    if (o.otvor) for (const ot of o.otvor) if (!ot.chybi && ot.s < 0) pod.push([ot.x, f(ot.x)]);
    pod.push([o.L, f(o.L)]);
    if (bV[2] > o.L + 0.5) pod.push([bV[2], f(bV[2])]);
    const yPata = q => X([q, 0])[1];
    pod.sort((a, b) => a[0] - b[0]);
    pod.forEach(([x, txt], i) => {
      const P1 = X([0, o.plochy(-1, 0.4) ? o.plochy(-1, 0.4).vne : bV[1]]), P2x = X([x, 0])[0];
      // vynášecí čáry od spodní obrysové hrany do řady kót
      const yK = yDole + 7 + i * radek;
      V.kota([P1[0], yK], [P2x, yK], 0, txt);
      V.L([[P1[0], P1[1] + 0.8], [P1[0], yK + 1.6]], 0.18);
      const ySpod = (() => { const q = o.plochy(-1, Math.min(x, o.konec.dolni - 0.01)); return q && x <= o.konec.dolni ? X([x, q.vne])[1] : yDole; })();
      V.L([[P2x, Math.min(ySpod, yK) + 0.8], [P2x, yK + 1.6]], 0.18);
      void yPata;
    });
    if (bV[0] < -0.3) V.kota([X([bV[0], 0])[0], yDole + 7 + pod.length * radek], [X([0, 0])[0], yDole + 7 + pod.length * radek], 0, f(-bV[0]), { textPred: true });
    const yPodKot = yDole + 7 + (pod.length + (bV[0] < -0.3 ? 1 : 0)) * radek;

    // --- kóty nad bokorysem: čelist a rukojeť (řetěz na jedné řadě)
    const yNad = X([0, bV[3]])[1] - 6;
    const vneH = x => { const q = o.plochy(1, x); return q ? q.vne : null; };
    const vynes = (x, y) => { const Y = vneH(Math.min(Math.max(x, 0.01), o.konec.horni - 0.01)); V.L([[X([x, 0])[0], (Y != null ? X([x, Y])[1] : yNad + 3) - 0.8], [X([x, 0])[0], y - 1.6]], 0.18); };
    vynes(0, yNad); vynes(o.Lc, yNad); vynes(o.xp, yNad); vynes(o.L, yNad);
    V.kota([X([0, 0])[0], yNad], [X([o.Lc, 0])[0], yNad], 0, `${f(o.Lc)}`);
    V.kota([X([o.Lc, 0])[0], yNad], [X([o.xp, 0])[0], yNad], 0, `${f(o.xp - o.Lc)}`);
    V.kota([X([o.xp, 0])[0], yNad], [X([o.L, 0])[0], yNad], 0, `${f(o.L - o.xp)}`);
    V.T(X([o.Lc / 2, 0])[0], yNad - 4.4, t('čelist'), 2.1, 'c', 0, { c: BARVY.popis });
    V.T(X([(o.xp + o.L) / 2, 0])[0], yNad - 4.4, t('rukojeť'), 2.1, 'c', 0, { c: BARVY.popis });

    // --- svislé kóty vlevo: špička a celková výška; vpravo řetěz tlouštěk u konce rukojeti
    const xL = X([bV[0], 0])[0];
    const qS = [o.plochy(1, 0.5), o.plochy(-1, 0.5)];
    if (qS[0] && qS[1]) {
      const A = X([0.5, qS[1].vne]), B = X([0.5, qS[0].vne]);
      V.kota([xL - 6, A[1]], [xL - 6, B[1]], 0, f(qS[0].vne - qS[1].vne));
      V.L([[A[0] - 0.8, A[1]], [xL - 7.6, A[1]]], 0.18); V.L([[B[0] - 0.8, B[1]], [xL - 7.6, B[1]]], 0.18);
    }
    {
      const A = X([bA[0], bA[1]]), B = X([bA[0], bA[3]]);
      const xa = ramena.flat().reduce((a, q) => (q[1] < a[1] ? q : a), [0, Infinity]), xb = ramena.flat().reduce((a, q) => (q[1] > a[1] ? q : a), [0, -Infinity]);
      V.kota([xL - 13, A[1]], [xL - 13, B[1]], 0, f(bA[3] - bA[1]));
      V.L([[X(xa)[0] - 0.8, A[1]], [xL - 14.6, A[1]]], 0.18); V.L([[X(xb)[0] - 0.8, B[1]], [xL - 14.6, B[1]]], 0.18);
    }
    const xe = Math.max(o.xp + 2, Math.min(o.rukojetDo, o.konec.horni, o.konec.dolni) - 2);
    const qH = o.plochy(1, xe), qD = o.plochy(-1, xe);
    if (qH && qD) {
      const xr = X([bV[2], 0])[0] + 6, ys = [qD.vne, qD.vni, qH.vni, qH.vne];
      for (const y of ys) V.L([[X([xe, y])[0] + 0.8, X([0, y])[1]], [xr + 1.6, X([0, y])[1]]], 0.18);
      for (let i = 0; i < 3; i++) if (ys[i + 1] - ys[i] > 0.05) V.kota([xr, X([0, ys[i]])[1]], [xr, X([0, ys[i + 1]])[1]], 0, f(ys[i + 1] - ys[i]), { bok: true });
    }

    // --- odkazy nad bokorysem (průměry a prvky), rozložené zleva doprava
    const odk = [];
    if (o.kloub) odk.push([[o.xp, 0], `Ø ${f(o.kloub.d, 2)} ${t('čep')} · ${t('díra')} Ø ${f(2 * o.kloub.rDiraU, 2)}`]);
    else if (o.zarez) odk.push([[o.xp, 0], `${t('zářez cívky')} R ${f(o.zarez.r, 2)}`]);
    else if (o.oko) odk.push([[o.xp + o.oko.R, 0], `${t('pružné oko')} R ${f(o.oko.R)}`]);
    else if (prm) odk.push([[prm.Xmax, prm.yc], `${t('oblouk')} t ${f(prm.t, 1)} · R ${f(prm.R, 1)}`]);
    if (o.snura) odk.push([[o.snura.x, 0], `Ø ${f(2 * o.snura.r)} ${t('šňůra')}`]);
    if (o.snura2) odk.push([[o.snura2.x, 0], `Ø ${f(2 * o.snura2.r)}`]);
    if (o.magnet) { const q = o.plochy(o.magnet.s, o.magnet.x); if (q) odk.push([[o.magnet.x, o.magnet.s * (Math.abs(q.vni) + 0.5)], `${t('magnet')} Ø ${f(2 * o.magnet.r - 0.2)} × ${f(o.magnet.h - 0.2)}`]); }
    if (o.otvor) for (const ot of o.otvor) if (!ot.chybi && ot.s > 0) odk.push([[ot.x, ot.y], `Ø ${f(2 * ot.r)}`]);
    if (o.hacek && !o.hacek.chybi && o.hacek.C) odk.push([[o.hacek.C[0], o.hacek.C[1] + (o.hacek.rIn || 0)], `${t({ hacek: 'háček', oko: 'oko', klip: 'klip' }[o.hacek.tvar] || 'háček')} Ø ${f(2 * (o.hacek.rIn || 0))}${o.hacek.dno ? ` · ${t('dno')} ${f(o.hacek.dno)}` : ''}`]);
    if (o.celist && o.celist.typ) odk.push([[(o.celist.od + o.celist.do) / 2, 0], t(K.PROFILY_CELISTI[o.celist.typ] || o.celist.typ).split(' –')[0]]);
    odk.sort((a, b) => a[0][0] - b[0][0]);
    let xMin = okno[0] - 4;
    const yOdk = yNad - 9.5;
    // odkazy ve výšce nadpisu bokorysu začínají až za ním
    if (Math.abs(yOdk - (OK + 21)) < 4.5) xMin = Math.max(xMin, okno[0] - 6 + sirkaTextu(nadpisB, 2.8) * 1.08 + 3);
    odk.forEach(([Q, txt], i) => {
      const Qv = X(Q), w = sirkaTextu(t(txt), 2.4) + 2.5;
      const radekO = i % 2, ySh = yOdk - radekO * 0;
      let xs = Math.max(xMin, Qv[0] - w / 2);
      if (xs + w > PRAVY - 6) xs = PRAVY - 6 - w;
      V.odkaz(Qv, [xs, ySh], txt, { h: 2.4, vlevo: false });
      xMin = xs + w + 3;
    });

    // --- pohled shora (promítá se pod bokorys, stejné měřítko, z dolů = −z)
    const yShora0 = yPodKot + 9;
    V.T(okno[0] - 6, yShora0 - 2.5, `${t('Pohled shora')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
    const Z = pohled(s, x0v, yShora0 + 4 + o.W / 2 * s);              // q = [x, z]: z nahoru = k divákovi vzadu
    const W2 = o.W / 2;
    const obdel = (xa, xb, za, zb, sir = 0.5, d) => V.L([Z([xa, za]), Z([xb, za]), Z([xb, zb]), Z([xa, zb])], sir, true, d);
    const xh0 = o.mez.horni[0], xh1 = o.konec.horni, xd1 = o.konec.dolni;
    V.P([[Z([xh0, -W2]), Z([xh1, -W2]), Z([xh1, W2]), Z([xh0, W2])]], BARVY.horni);
    obdel(xh0, xh1, -W2, W2);
    if (xd1 > xh1 + 0.2) { V.P([[Z([xh1, -W2]), Z([xd1, -W2]), Z([xd1, W2]), Z([xh1, W2])]], BARVY.dolni); obdel(xh1, xd1, -W2, W2); }
    const hk = o.hacek && !o.hacek.chybi ? o.hacek : null;
    if (hk) {
      const hb = mez([hk.body.map(q => [q[0], q[1]])]), sh = (hk.sirka || o.W) / 2;
      if (hb[2] > Math.max(xh1, xd1) + 0.3) { const xa = Math.max(xh1, xd1); V.P([[Z([xa, -sh]), Z([hb[2] + hk.t / 2, -sh]), Z([hb[2] + hk.t / 2, sh]), Z([xa, sh])]], BARVY.horni); obdel(xa, hb[2] + hk.t / 2, -sh, sh); }
    }
    if (prm) {
      // přesmyknutý: oblouk za koncem rukojetí, v křížení dva pásy po polovině šířky s mezerou
      const xa = Math.max(xh1, xd1), xb = prm.Xmax + prm.t / 2;
      V.P([[Z([xa, -W2]), Z([xb, -W2]), Z([xb, W2]), Z([xa, W2])]], BARVY.pruzina); obdel(xa, xb, -W2, W2);
      for (const z of [-prm.vule / 2, prm.vule / 2]) V.L([Z([prm.Xa, z]), Z([prm.Xb, z])], 0.35);
      for (const x of [prm.Xa, prm.Xb]) V.L([Z([x, -W2]), Z([x, W2])], 0.25, false, 'c');
    }
    V.L([Z([xh0 - 3 / s, 0]), Z([(prm ? prm.Xmax + prm.t / 2 : Math.max(xh1, xd1)) + 3 / s, 0])], 0.18, false, 'o');
    // oka kloubu: dělicí čáry mezi oky v okolí osy, osa čepu
    if (o.kloub) {
      const r = o.kloub.rKc, hr = [...o.kloub.oka.U, ...o.kloub.oka.L].flat().filter(z => Math.abs(Math.abs(z) - W2) > 0.05);
      for (const z of hr) V.L([Z([o.xp - r, z]), Z([o.xp + r, z])], 0.35);
      V.L([Z([o.xp - r, -W2]), Z([o.xp - r, W2])], 0.25, false, 'c'); V.L([Z([o.xp + r, -W2]), Z([o.xp + r, W2])], 0.25, false, 'c');
    }
    if (!prm) V.L([Z([o.xp, -W2 - 2.5 / s]), Z([o.xp, W2 + 2.5 / s])], 0.18, false, 'o');
    for (const sn of [o.snura, o.snura2]) if (sn) { V.L([Z([sn.x - sn.r, -W2]), Z([sn.x - sn.r, W2])], 0.25, false, 'c'); V.L([Z([sn.x + sn.r, -W2]), Z([sn.x + sn.r, W2])], 0.25, false, 'c'); }
    if (o.zarez) { V.L([Z([o.xp - o.zarez.r, -W2]), Z([o.xp - o.zarez.r, W2])], 0.25, false, 'c'); V.L([Z([o.xp + o.zarez.r, -W2]), Z([o.xp + o.zarez.r, W2])], 0.25, false, 'c'); }
    if (o.magnet && o.magnet.s > 0) V.L(kruh([o.magnet.x, 0], o.magnet.r, 40).map(Z), 0.25, true, 'c');
    if (o.vroubky) for (const x of o.vroubky.x) V.L([Z([x, -W2 + 0.6]), Z([x, W2 - 0.6])], 0.18);
    // boční vedení: líce obou ramen v pásu u strany −z (horní za osou, dolní před ní) čárkovaně
    if (o.vedeni && !o.vedeni.chybi) for (const sg of [1, -1]) { const g = o.vedeni, xa = sg > 0 ? o.xp + g.r1 : o.xp - g.r1 - g.L; obdel(xa, xa + g.L, -W2, -W2 + g.tl, 0.25, 'c'); }
    // kóty pohledu shora: šířka, oka kloubu
    const zx = Z([xh0, 0])[0];
    V.kota([zx - 13, Z([0, -W2])[1]], [zx - 13, Z([0, W2])[1]], 0, f(o.W));
    V.L([[zx - 0.8, Z([0, -W2])[1]], [zx - 14.6, Z([0, -W2])[1]]], 0.18); V.L([[zx - 0.8, Z([0, W2])[1]], [zx - 14.6, Z([0, W2])[1]]], 0.18);
    if (o.kloub) {
      const hrany = [...new Set([-W2, ...[...o.kloub.oka.U, ...o.kloub.oka.L].flat(), W2].map(z => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
      const xk = Z([o.xp + o.kloub.rKc, 0])[0], xr = Z([Math.max(xh1, xd1), 0])[0] + 6;
      for (const z of hrany) V.L([[xk + 0.8, Z([0, z])[1]], [xr + 1.6, Z([0, z])[1]]], 0.18);
      for (let i = 0; i + 1 < hrany.length; i++) if (hrany[i + 1] - hrany[i] > 0.05) V.kota([xr, Z([0, hrany[i]])[1]], [xr, Z([0, hrany[i + 1]])[1]], 0, f(hrany[i + 1] - hrany[i], 2), { bok: true });
      V.T(xr + 6, Z([0, W2])[1] - 1.5, t('oka kloubu'), 2.1, 'l', 0, { c: BARVY.popis });
    }

    // --- otevřený kolíček
    const yOtev0 = Z([0, -W2])[1] + 12;
    const otev = mech.otevreni ? mech.otevreni(th) : 0;
    V.T(okno[0] - 6, yOtev0, `${t('Otevřený na doraz')} (M ${nazevM(sO)})`, 2.8, 'l', 0, { tl: true });
    const xO = okno[0] + 14 + (wOkna - (bO[2] - bO[0]) * sO) / 2 - bO[0] * sO;
    const O = pohled(sO, xO, yOtev0 + 6 + bO[3] * sO);
    kresliRamena(V, O, rezy, { tr: trO, bezPruziny: true });
    kresliDuchy(V, O, m.duchove, { tr: trO, jen: du => ['horni', 'dolni', 'stred'].includes(du.otoc) });
    const C = O(C0);
    // osy ramen a úhel rozevření
    if (th > 0.005) {
      // osy ramen prodloužené za špičky, oblouk úhlu až za nimi (ve volném místě); přesmyknutý má osu daleko vpravo – úhel jen textem
      const rU = (o.xp - Math.min(0, bA[0])) * sO + 16;
      if (!prm) {
        for (const sg of [1, -1]) V.L([C, [C[0] - (rU + 3) * Math.cos(th / 2), C[1] - sg * (rU + 3) * Math.sin(th / 2)]], 0.18, false, 'o');
        V.kotaUhlu(C, rU, Math.PI - th / 2, Math.PI + th / 2, `${f(th / RAD, 1)}°`, { rt: 2 });
      }
      // otevření mezi špičkami čelistí
      const qh = o.plochy(1, Math.max(0.4, o.xc * 0.2)), qd = o.plochy(-1, Math.max(0.4, o.xc * 0.2));
      if (qh && qd) {
        const A = O(otoc([Math.max(0.4, o.xc * 0.2), qd.vni], C0, -th / 2)), B = O(otoc([Math.max(0.4, o.xc * 0.2), qh.vni], C0, th / 2));
        const xk = Math.min(A[0], B[0]) - 5;
        V.L([[A[0] - 0.8, A[1]], [xk - 1.6, A[1]]], 0.18); V.L([[B[0] - 0.8, B[1]], [xk - 1.6, B[1]]], 0.18);
        V.kota([xk, A[1]], [xk, B[1]], 0, `${f(otev)}`);
      }
      V.T(Math.max(...[...rezy.horni, ...rezy.dolni].flat().map(q => O(trO.horni(q))[0])) + 4, C[1] + 1, `${t('otevření čelistí')} ${f(otev)} mm · ${t('stisk')} ${f(mech.Fprsty, 1)} N`, 2.4, 'l', 0, { c: BARVY.popis });
    }

    // --- pravý sloupec: parametry, kusovník, razítko
    const tv = p.telo, mat = K.MATERIALY[p.tisk.material];
    const radky = [
      [t('Délka × šířka'), `${f(o.L - o.x0)} × ${f(o.W)} mm`],
      [t('Tloušťka ramene'), `${f(tv.tloustka)}${tv.tloustkaDolni > 0 ? ' / ' + f(tv.tloustkaDolni) : ''} mm`],
      [t('Tvar těla'), t(K.TVARY[tv.tvar] ? K.TVARY[tv.tvar].nazev : tv.tvar) + (p.skica.zapnuta ? ' · ' + t('skica') : '')],
      [t('Čelisti'), `${t((K.PROFILY_CELISTI[p.celisti.profil] || '').split(' –')[0])}, ${f(o.Lc)} mm`],
      prm ? [t('Křížení ramen'), `${f(prm.Xa, 1)}–${f(prm.Xb, 1)} mm`] : [t('Osa od špičky'), `${f(o.xp)} mm`],
      [t('Pružina'), t(K.DRUHY[p.pruzina].nazev)],
      [t('Kloub'), o.kloub ? `${t(K.CEPY[p.cep.druh].nazev.split(' (')[0])} Ø ${f(o.kloub.d, 2)}` : o.zarez ? `${t('cívka v zářezu')} R ${f(o.zarez.r, 2)}${o.vedeni && !o.vedeni.chybi ? ' · ' + t('boční vedení') : ''}`
        : prm ? `${t('oblouk')} t ${f(prm.t, 1)} · ${t('přesah')} ${f(prm.a)} mm` : t('pružné oko')],
      [t('Materiál · výplň'), `${mat.nazev} · ${f(p.tisk.vypln, 0)} %`],
      [t('Sevření látky'), `${f(mech.Fsevreni, 1)} N`, mech.Fsevreni < 1.5],
      [t('Stisk prstů'), `${f(mech.Fprsty, 1)} N`, mech.Fprsty > 45],
      [t('Max. otevření'), `${f(otev)} mm · ${f(th / RAD, 1)}°`],
    ];
    if (meta.gramy) radky.push([t('Hmotnost'), `≈ ${f(meta.gramy, 1)} g`]);
    let y = tabulka(V, OK + 8, t('Parametry'), radky);
    const kus = [];
    for (const d of (meta.dily && meta.dily.length ? meta.dily : o.dily)) kus.push([`${d.ks}×`, t(d.nazev), '']);
    for (const r of K.kusovnik(p, o)) kus.push([`${r.ks}×`, r.co, '']);
    y = tabulka(V, y, t('Kusovník'), kus.slice(0, 9), { h: 2.15, rv: 3.6 });
    const yR = razitko(V, meta, p, 1, 2, nazevM(s), t('Výkres sestavy – kolíček'));
    if (y > yR - 2) V.T(PRAVY, yR - 2, '…', 2.4);
    kontrolniUsecka(V);
    return { W: W0, H: H0, prvky: V.prvky, nazev: 'kolicek' };
  }

  /* ========== LIST 2: pružina ========== */
  function listPruzina(p, o, m, meta) {
    const druh = K.DRUHY[p.pruzina], V = novyList('pruzina'), mech = o.mech, prm = o.presmyk && !o.presmyk.chybi ? o.presmyk : null;
    ramecek(V, `${t('Pružina')} – ${t(druh.nazev)}`, t(druh.popis));
    const okno = { x0: OK + 6, x1: PRAVY - 8, y0: OK + 22, y1: H0 - OK - 14 };
    let s = 1, radky = [], poznamka = '';
    const kreslic = {
      kov: () => zkrutna(), tlacna: () => tlacna(), dratU: () => dratU(), pasek: () => pasek(), gumicka: () => gumicka(), tpu: () => tpu(),
    };
    const sig = th => (mech.jednotka === '%' ? `${f(mech.sigma(th), 0)} %` : `${f(mech.sigma(th), 0)} MPa`);
    const mechRadky = () => {
      const r = [];
      if (mech.k != null) r.push([t('Tuhost v ose kloubu'), `${f(mech.k * RAD, 2)} N·mm/°`]);
      if (mech.M) { r.push([t('Moment zavřeno'), `${f(mech.M(0), 1)} N·mm`]); r.push([t('Moment otevřeno'), `${f(mech.M(mech.thetaMax), 1)} N·mm`]); }
      r.push([t('Napětí max.'), `${sig(mech.thetaMax)} / ${f(mech.dov, 0)}${mech.jednotka === '%' ? ' %' : ' MPa'}`, mech.sigma(mech.thetaMax) > mech.dov]);
      r.push([t('Sevření látky'), `${f(mech.Fsevreni, 1)} N`]);
      r.push([t('Stisk prstů'), `${f(mech.Fprsty, 1)} N`]);
      return r;
    };

    /* --- zkrutná pružina z kolíčku: čelní pohled (úhly nohou) a bokorys cívky */
    function zkrutna() {
      const d = o.drat, De = d.D, Dm = d.Dm, Di = d.Di, Lb = d.delka, noha = d.noha;
      const volny = p.kov.volnyUhel * RAD, montaz = o.montaz != null ? o.montaz : volny;
      const drevo = p.pruzina !== 'kov_plast';
      const otevr = drevo ? montaz + mech.thetaMax : Math.max(0, montaz - mech.thetaMax);
      const maxU = Math.max(volny, montaz, otevr);
      // čelní pohled: rozměr ~ (De/2 + noha) × 2·(De/2 + noha·sin(maxU/2))
      const wC = De / 2 + noha + 4, hC = 2 * (De / 2 + noha * Math.sin(Math.min(Math.PI / 2, maxU / 2))) + 4;
      s = meritkoPro(wC + 14, hC + 16, 118, okno.y1 - okno.y0 - 46, 5);
      const sB = meritkoPro(Lb + 8, De + 6, 52, 60, 10);
      const Cc = [okno.x0 + 28 + De / 2 * s, okno.y0 + 18 + hC / 2 * s];
      V.T(okno.x0, okno.y0, `${t('Čelní pohled – v ose cívky')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      // cívka: vnější a vnitřní kružnice, mezikruží vybarvené
      V.P([kruh(Cc, De / 2 * s, 64), kruh(Cc, Di / 2 * s, 64)], BARVY.kov);
      V.L(kruh(Cc, De / 2 * s, 64), 0.5, true); V.L(kruh(Cc, Di / 2 * s, 64), 0.5, true);
      V.kriz(Cc, De / 2 * s);
      // noha pod úhlem a (od osy +x, matematicky): tečně z cívky, šířka = drát
      const noha2D = (a, sir, d1, barva) => {
        const u = [Math.cos(a), Math.sin(a)], nrm = [-u[1] * Math.sign(a || 1), u[0] * Math.sign(a || 1)];
        const T0 = [Cc[0] + (Dm / 2) * s * nrm[0] * 0, Cc[1]], zac = [Cc[0] + Dm / 2 * s * Math.cos(a + Math.sign(a || 1) * Math.PI / 2), Cc[1] - Dm / 2 * s * Math.sin(a + Math.sign(a || 1) * Math.PI / 2)];
        void T0; void nrm;
        const kon = [zac[0] + noha * s * u[0], zac[1] - noha * s * u[1]];
        V.L([zac, kon], sir, false, d1, barva);
        return { zac, kon };
      };
      const sirD = Math.max(0.4, d.d * s);
      // otevřeno (jen tence), po montáži (čárkovaně), volně (plně)
      if (Math.abs(otevr - montaz) > 0.5 * RAD) for (const sg of [1, -1]) noha2D(sg * otevr / 2, 0.25, 'c', '#888888');
      if (Math.abs(montaz - volny) > 0.5 * RAD) for (const sg of [1, -1]) noha2D(sg * montaz / 2, 0.3, 'c', '#000000');
      const nv = [1, -1].map(sg => noha2D(sg * volny / 2, sirD, undefined, BARVY.drat));
      // úhlové kóty (od osy cívky)
      // úhly: oblouky za konci nohou, hodnota u horního konce; co znamenají, říká legenda pod pohledem
      const uhly = [[volny, t('volná pružina'), 'plně']];
      if (Math.abs(montaz - volny) > 0.5 * RAD) uhly.push([montaz, t('po montáži – kolíček zavřený'), 'c']);
      if (Math.abs(otevr - montaz) > 0.5 * RAD) uhly.push([otevr, t('kolíček otevřený na doraz'), 'c2']);
      uhly.forEach(([u], i) => V.kotaUhlu(Cc, (De / 2 + noha + 3 + i * 5.5 / s * 1) * s, -u / 2, u / 2, `${f(u / RAD, u < 10 * RAD ? 1 : 0)}°`, { a: u / 2 + Math.min(10 * RAD, 3.5 / ((De / 2 + noha + 3 + i * 5.5 / s) * s)), rt: 1.2 }));
      const yLeg = Cc[1] + hC / 2 * s + 12;
      uhly.forEach(([u, popis, styl], i) => {
        const yy = yLeg + i * 4.2;
        if (styl === 'plně') V.L([[okno.x0 + 2, yy - 0.9], [okno.x0 + 12, yy - 0.9]], Math.min(1.2, sirD), false, undefined, BARVY.drat);
        else V.L([[okno.x0 + 2, yy - 0.9], [okno.x0 + 12, yy - 0.9]], styl === 'c' ? 0.3 : 0.25, false, 'c', styl === 'c' ? '#000000' : '#888888');
        V.T(okno.x0 + 15, yy, `${popis}: ${f(u / RAD, 1)}° ${t('mezi nohama')}`, 2.4, 'l');
      });
      // délka nohy (od tečného bodu na cívce) a průměry
      const A = nv[0].zac, B = nv[0].kon, dlouha = (A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2;
      if (dlouha > 1) V.kota(A, B, 5 + sirD, `${f(noha)}`);
      V.kota([Cc[0] - De / 2 * s, Cc[1] + hC / 2 * s + 2], [Cc[0] + De / 2 * s, Cc[1] + hC / 2 * s + 2], 0, `Ø ${f(De, 2)}`);
      for (const sg of [-1, 1]) V.L([[Cc[0] + sg * De / 2 * s, Cc[1] + 0.8], [Cc[0] + sg * De / 2 * s, Cc[1] + hC / 2 * s + 3.6]], 0.18);
      V.odkaz([Cc[0] - Di / 2 * s * 0.7071, Cc[1] - Di / 2 * s * 0.7071], [okno.x0 + 2, Cc[1] - (De / 2 + 4) * s - 6], `Ø ${f(Di, 2)} ${t('vnitřní')}`, { vlevo: false });

      // bokorys cívky: závity jako průřezy drátu nahoře/dole a šikmé spojnice
      const xb0 = Math.max(Cc[0] + (noha + De / 2 + 4) * s + 28, okno.x1 - 16 - Lb * sB), yb = okno.y0 + 22 + De / 2 * sB;
      V.T(xb0 - 10, okno.y0, `${t('Bokorys cívky')} (M ${nazevM(sB)})`, 2.8, 'l', 0, { tl: true });
      const n = d.n, r = d.d / 2, zav = Math.max(1, Math.round(n * 2) / 2);
      const B2 = q => [xb0 + q[0] * sB, yb - q[1] * sB];
      V.L([B2([-2, 0]), B2([Lb + 2, 0])], 0.18, false, 'o');
      const horni = [], dolni = [];
      for (let i = 0; i <= Math.ceil(zav); i++) { const x = r + i * d.d; if (x <= Lb - r + 1e-6) horni.push(x); }
      for (let i = 0; i < horni.length; i++) { const x = Math.min(Lb - r, horni[i] + d.d / 2); if (i < Math.floor(zav) || x <= Lb - r) dolni.push(x); }
      // přední strany závitů (spojnice horní → dolní kruh)
      for (let i = 0; i < Math.min(horni.length, dolni.length); i++) {
        const a = B2([horni[i], Dm / 2]), b = B2([dolni[i], -Dm / 2]);
        V.L([a, b], Math.max(0.35, d.d * sB), false, undefined, '#7d8792');
      }
      for (const x of horni) { V.P([kruh(B2([x, Dm / 2]), r * sB, 20)], BARVY.drat); }
      for (const x of dolni) { V.P([kruh(B2([x, -Dm / 2]), r * sB, 20)], BARVY.drat); }
      // nohy (konce do stran)
      V.L([B2([horni[0], Dm / 2]), B2([horni[0] - 3, Dm / 2 + 2])], Math.max(0.35, d.d * sB), false, undefined, BARVY.drat);
      V.L([B2([dolni[dolni.length - 1], -Dm / 2]), B2([dolni[dolni.length - 1] + 3, -Dm / 2 - 2])], Math.max(0.35, d.d * sB), false, undefined, BARVY.drat);
      // kóty bokorysu
      const yK = B2([0, -De / 2])[1] + 7;
      V.kota([B2([0, 0])[0], yK], [B2([Lb, 0])[0], yK], 0, f(Lb, 1));
      for (const x of [0, Lb]) V.L([[B2([x, 0])[0], B2([0, -De / 2])[1] + 0.8], [B2([x, 0])[0], yK + 1.6]], 0.18);
      const xK = B2([Lb, 0])[0] + 9;
      V.kota([xK, B2([0, De / 2])[1]], [xK, B2([0, -De / 2])[1]], 0, `Ø ${f(De, 2)}`);
      for (const yy of [De / 2, -De / 2]) V.L([[B2([Lb, 0])[0] + 0.8, B2([0, yy])[1]], [xK + 1.6, B2([0, yy])[1]]], 0.18);
      V.odkaz(B2([horni[Math.min(1, horni.length - 1)], Dm / 2 + r]), [B2([0, 0])[0] + 2, B2([0, De / 2])[1] - 7], `${t('drát')} Ø ${f(d.d, 2)}`, { vlevo: false });
      V.T(B2([Lb / 2, 0])[0], yK + 6.5, `${f(n)} ${t('záv.')} · ${t('stoupání')} ${f(d.d, 2)} mm`, 2.3, 'c', 0, { c: BARVY.popis });
      sablonaUhlu(yLeg + uhly.length * 4.2 + 3, Cc[1] + hC / 2 * s + 8, De, noha, volny);
      // u třmenu: nohy po bocích – schéma
      if (p.pruzina === 'kov_trmen') poznamka = t('Nohy vedou po bocích ramen: jedna nahoru přes horní stranu, druhá dolů přes spodní – konce v příčných zářezech (třmen).');
      else if (drevo) poznamka = t('Cívka sedí v zářezech uprostřed ramen (opěrný bod), nohy v drážkách na vnější straně čelistí.');
      else poznamka = t('Cívka je navlečená na čepu mezi oky kloubu, nohy se opírají zevnitř o rukojeti.');
      radky = [
        [t('Drát d'), `Ø ${f(d.d, 2)} mm`], [t('Vnější průměr De'), `Ø ${f(De, 2)} mm`], [t('Střední průměr Dm'), `Ø ${f(Dm, 2)} mm`],
        [t('Vnitřní průměr Di'), `Ø ${f(Di, 2)} mm`], [t('Index C = Dm/d'), f(Dm / d.d, 2), Dm / d.d < 3], [t('Závitů n'), f(n)],
        [t('Délka cívky'), `${f(Lb, 1)} mm`], [t('Délka nohy'), `${f(noha)} mm`], [t('Volný úhel'), `${f(volny / RAD, 0)}°`],
        [t('Úhel po montáži'), o.montaz != null ? `${f(montaz / RAD, 1)}°` : '–'], [t('Předpětí'), `${f((mech.predpeti || 0) / RAD, 1)}°`],
        ...mechRadky(),
      ];
      if (p.kov.predloha && K.KOVOVE[p.kov.predloha] && p.kov.predloha !== 'vlastni') radky.unshift([t('Předloha'), t(K.KOVOVE[p.kov.predloha].nazev).split(' (')[0]]);
    }

    /* --- tlačná pružina: volná, sestavená, na doraz */
    function tlacna() {
      const v = o.vinuta, d = v.d, Dm = v.Dm, De = v.D, L0 = v.L0, Li = v.Li, Ls = v.Ls || (v.n + 2) * d;
      s = MERITKA.find(x => x <= 6 && 3 * De * x + 100 <= okno.x1 - okno.x0 && L0 * x + 40 <= okno.y1 - okno.y0) || 1;
      V.T(okno.x0, okno.y0, `${t('Tlačná pružina')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const yDno = okno.y0 + 14 + L0 * s;
      const kresli = (xc, Ld, popis) => {
        const zav = v.n + 2, kroku = Math.ceil(zav * 32), osa = [];
        for (let i = 0; i <= kroku; i++) {
          const u = i / kroku, fi = 2 * Math.PI * zav * u;
          // uzavřené konce: první a poslední závit bez stoupání
          const uu = zav <= 2 ? u : Math.min(1, Math.max(0, (u * zav - 1) / (zav - 2)));
          osa.push([Dm / 2 * Math.cos(fi), d / 2 + (Ld - d) * uu, Math.sin(fi)]);
        }
        const X2 = q => [xc + q[0] * s, yDno - q[1] * s];
        // zadní části slabě, přední silně (dojem šroubovice)
        const sir = Math.max(0.35, d * s);
        let usek = [], vpredu = null;
        const flush = () => { if (usek.length > 1) V.L(usek, vpredu ? sir : sir * 0.8, false, undefined, vpredu ? BARVY.drat : '#a9b0b8'); usek = []; };
        for (const q of osa) { const vp = q[2] >= 0; if (vp !== vpredu) { if (usek.length) { const last = usek[usek.length - 1]; flush(); usek = [last]; } vpredu = vp; } usek.push(X2(q)); }
        flush();
        V.L([X2([0, -2]), X2([0, Ld + 2])], 0.18, false, 'o');
        V.T(xc, yDno + 6, popis, 2.4, 'c', 0, { c: BARVY.popis });
        return X2;
      };
      const kx = okno.x0 + 26 + De / 2 * s, krok = De * s + 30;
      const Xv = kresli(kx, L0, t('volná'));
      V.kota([Xv([-De / 2, 0])[0] - 7, Xv([0, 0])[1]], [Xv([-De / 2, 0])[0] - 7, Xv([0, L0])[1]], 0, `L0 = ${f(L0)}`);
      for (const y of [0, L0]) V.L([[Xv([-De / 2, 0])[0] - 0.8, Xv([0, y])[1]], [Xv([-De / 2, 0])[0] - 8.6, Xv([0, y])[1]]], 0.18);
      V.kota(Xv([-De / 2, L0 + 1]), Xv([De / 2, L0 + 1]), 5, `Ø ${f(De, 2)}`);
      V.odkaz(Xv([De / 2, L0 * 0.5]), [Xv([De / 2, 0])[0] + 6, Xv([0, L0 * 0.75])[1]], `${t('drát')} Ø ${f(d, 2)}`, { vlevo: false });
      const Xs = kresli(kx + krok + 10, Li, t('v kolíčku – zavřený'));
      V.kota([Xs([De / 2, 0])[0] + 7, Xs([0, 0])[1]], [Xs([De / 2, 0])[0] + 7, Xs([0, Li])[1]], 0, `${f(Li)}`);
      for (const y of [0, Li]) V.L([[Xs([De / 2, 0])[0] + 0.8, Xs([0, y])[1]], [Xs([De / 2, 0])[0] + 8.6, Xs([0, y])[1]]], 0.18);
      const Lo = Math.max(Ls, Li - mech.thetaMax * (v.xk - o.xp));
      const Xo = kresli(kx + 2 * (krok + 10), Lo, t('kolíček otevřený'));
      V.kota([Xo([De / 2, 0])[0] + 7, Xo([0, 0])[1]], [Xo([De / 2, 0])[0] + 7, Xo([0, Lo])[1]], 0, `${f(Lo)}`);
      for (const y of [0, Lo]) V.L([[Xo([De / 2, 0])[0] + 0.8, Xo([0, y])[1]], [Xo([De / 2, 0])[0] + 8.6, Xo([0, y])[1]]], 0.18);
      poznamka = t('Konce pružiny sedí v jamkách obou rukojetí; první a poslední závit jsou dosednuté (uzavřené konce).');
      radky = [
        [t('Drát d'), `Ø ${f(d, 2)} mm`], [t('Vnější průměr De'), `Ø ${f(De, 2)} mm`], [t('Střední průměr Dm'), `Ø ${f(Dm, 2)} mm`],
        [t('Index C = Dm/d'), f(Dm / d, 2), Dm / d < 3], [t('Činných závitů n'), f(v.n)], [t('Volná délka L0'), `${f(L0)} mm`],
        [t('Sestavená délka'), `${f(Li)} mm`], [t('Délka na doraz Ls'), `${f(Ls, 1)} mm`], [t('Hloubka jamek'), `${f(v.hs, 1)} mm`],
        [t('Tuhost'), mech.kLin != null ? `${f(mech.kLin, 3)} N/mm` : '–'], [t('Síla zavřeno'), mech.F ? `${f(mech.F(0), 1)} N` : '–'],
        ...mechRadky(),
      ];
    }

    /* --- U sponka z drátu */
    function dratU() {
      const v = o.dratU, Lr = v.L, ra = v.ra, d = v.d;
      const roz = v.predpeti;                       // rozevření konců ve volném stavu navíc
      const sirU = 2 * ra + d + roz;
      s = meritkoPro(Lr + ra + 14, sirU + 30, okno.x1 - okno.x0 - 24, okno.y1 - okno.y0 - 60, 6);
      V.T(okno.x0, okno.y0, `${t('U sponka – volný tvar')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const C = [okno.x0 + 20 + ra * s, okno.y0 + 22 + (sirU / 2 + 6) * s];
      const X2 = q => [C[0] + q[0] * s, C[1] - q[1] * s];
      const a = Math.atan2(roz / 2, Lr), osa = [];
      for (let i = 0; i <= 24; i++) { const fi = Math.PI / 2 + Math.PI * i / 24; osa.unshift([ra * Math.cos(fi), ra * Math.sin(fi)]); }
      const kon = sg => [Lr * Math.cos(a), sg * (ra + Lr * Math.sin(a))];
      const b = [kon(-1), ...osa, kon(1)];
      // b je od dolního konce přes oblouk k hornímu
      V.L(b.map(X2), Math.max(0.4, d * s), false, undefined, BARVY.drat);
      // sestavený tvar čárkovaně (rovnoběžná ramínka)
      V.L([[Lr, -ra], [0, -ra]].map(X2), 0.25, false, 'c'); V.L([[0, ra], [Lr, ra]].map(X2), 0.25, false, 'c');
      V.L([X2([-ra - 3, 0]), X2([Lr + 4, 0])], 0.18, false, 'o');
      const yK = X2([0, -(ra + Lr * Math.sin(a))])[1] + 8;
      V.kota([X2([0, 0])[0], yK], [X2([Lr, 0])[0], yK], 0, f(Lr));
      V.L([[X2([0, 0])[0], X2([0, -ra])[1] + 0.8], [X2([0, 0])[0], yK + 1.6]], 0.18);
      V.L([[X2(kon(-1))[0], X2(kon(-1))[1] + 0.8], [X2(kon(-1))[0], yK + 1.6]], 0.18);
      const xK = X2(kon(1))[0] + 8;
      V.kota([xK, X2(kon(-1))[1]], [xK, X2(kon(1))[1]], 0, f(2 * (ra + Lr * Math.sin(a)) + 0, 1));
      V.L([[X2(kon(1))[0] + 0.8, X2(kon(1))[1]], [xK + 1.6, X2(kon(1))[1]]], 0.18); V.L([[X2(kon(-1))[0] + 0.8, X2(kon(-1))[1]], [xK + 1.6, X2(kon(-1))[1]]], 0.18);
      V.odkaz(X2([-ra * 0.7071, ra * 0.7071]), [okno.x0 + 2, X2([0, ra + Lr * Math.sin(a)])[1] - 8], `R ${f(ra, 1)} ${t('ohyb')}`, { vlevo: false });
      V.odkaz(X2([Lr * 0.6, ra + Lr * 0.6 * Math.sin(a)]), [X2([Lr * 0.6, 0])[0] + 4, X2([0, ra + Lr * Math.sin(a)])[1] - 8], `${t('drát')} Ø ${f(d, 2)}`, { vlevo: false });
      V.T(X2([Lr / 2, 0])[0], yK + 7, t('čárkovaně: ramínka v zavřeném kolíčku'), 2.3, 'c', 0, { c: BARVY.popis });
      poznamka = t('Ohněte kleštěmi kolem trnu o průměru 2R; ramínka pak rozevřete o předpětí. Konce zabruste.');
      radky = [[t('Drát d'), `Ø ${f(d, 2)} mm`], [t('Délka ramínka'), `${f(Lr)} mm`], [t('Poloměr ohybu R'), `${f(ra, 1)} mm`],
        [t('Rozvinutá délka'), `≈ ${f(Math.ceil(v.delkaDratu))} mm`], [t('Předpětí (konce)'), `${f(roz)} mm`], ...mechRadky()];
    }

    /* --- pásek pružinové oceli: pohled shora a bokem */
    function pasek() {
      const v = o.pasek, Lc = v.L + p.pasek.zasunuti + 1, b = v.b, tl = v.t;
      s = meritkoPro(Lc + 12, b + 10, okno.x1 - okno.x0 - 36, okno.y1 - okno.y0 - 80, 6);
      V.T(okno.x0, okno.y0, `${t('Pásek – pohled shora a bokem')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const C = [okno.x0 + 20, okno.y0 + 18 + b / 2 * s];
      const X2 = q => [C[0] + q[0] * s, C[1] - q[1] * s];
      V.P([[X2([0, -b / 2]), X2([Lc, -b / 2]), X2([Lc, b / 2]), X2([0, b / 2])]], BARVY.kov);
      V.L([X2([0, -b / 2]), X2([Lc, -b / 2]), X2([Lc, b / 2]), X2([0, b / 2])], 0.5, true);
      const xz = p.pasek.zasunuti + 1;
      V.L([X2([xz, -b / 2]), X2([xz, b / 2])], 0.25, false, 'c');
      V.T(X2([xz / 2, 0])[0], X2([0, 0])[1] + 1, t('zasunuto'), 2.1, 'c', 0, { c: BARVY.popis });
      const yK = X2([0, -b / 2])[1] + 8;
      V.kota([X2([0, 0])[0], yK], [X2([xz, 0])[0], yK], 0, f(xz));
      V.kota([X2([xz, 0])[0], yK], [X2([Lc, 0])[0], yK], 0, f(v.L));
      V.kota([X2([0, 0])[0], yK + 6.5], [X2([Lc, 0])[0], yK + 6.5], 0, f(Lc));
      for (const x of [0, xz, Lc]) V.L([[X2([x, 0])[0], X2([0, -b / 2])[1] + 0.8], [X2([x, 0])[0], yK + (x === xz ? 1.6 : 8.1)]], 0.18);
      const xK = X2([Lc, 0])[0] + 8;
      V.kota([xK, X2([0, -b / 2])[1]], [xK, X2([0, b / 2])[1]], 0, f(b, 1));
      for (const y of [-b / 2, b / 2]) V.L([[X2([Lc, 0])[0] + 0.8, X2([0, y])[1]], [xK + 1.6, X2([0, y])[1]]], 0.18);
      // bokem: tloušťka (zvětšená)
      const sT = Math.min(25, Math.max(s, 4 / tl)), yB = yK + 24;
      V.T(okno.x0, yB - 6, `${t('Bokem – tloušťka')} (${t('výška zvětšena')} ${f(sT / s, 1)}×)`, 2.6, 'l', 0, { tl: true });
      V.P([[[C[0], yB], [C[0] + Lc * s, yB], [C[0] + Lc * s, yB + tl * sT], [C[0], yB + tl * sT]]], BARVY.kov);
      V.L([[C[0], yB], [C[0] + Lc * s, yB], [C[0] + Lc * s, yB + tl * sT], [C[0], yB + tl * sT]], 0.5, true);
      V.odkaz([C[0] + Lc * s * 0.7, yB], [C[0] + Lc * s * 0.7 + 5, yB - 4], `t = ${f(tl, 2)} mm`, { vlevo: false });
      poznamka = t('Pásek (spárová měrka, pružinová ocel) se zasune do štěrbiny dolní rukojeti, volný konec tlačí na horní.');
      radky = [[t('Tloušťka t'), `${f(tl, 2)} mm`], [t('Šířka b'), `${f(b, 1)} mm`], [t('Pružná délka'), `${f(v.L)} mm`],
        [t('Zasunutí'), `${f(p.pasek.zasunuti)} mm`], [t('Celková délka'), `${f(Math.ceil(Lc))} mm`], [t('Předpětí'), `${f(v.predpeti, 1)} mm`], ...mechRadky()];
    }

    /* --- gumička / O‑kroužek */
    function gumicka() {
      const g = o.guma, ID = g.ID, cs = g.cs, OD = ID + 2 * cs;
      s = meritkoPro(2.3 * OD + 16, OD + 16, okno.x1 - okno.x0 - 40, okno.y1 - okno.y0 - 40, 6);
      V.T(okno.x0, okno.y0, `${t('O‑kroužek / gumička – volný')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const C = [okno.x0 + 18 + OD / 2 * s, okno.y0 + 16 + OD / 2 * s];
      V.P([kruh(C, OD / 2 * s, 72), kruh(C, ID / 2 * s, 72)], '#5b5b5b');
      V.L(kruh(C, OD / 2 * s, 72), 0.5, true); V.L(kruh(C, ID / 2 * s, 72), 0.5, true);
      V.kriz(C, OD / 2 * s);
      V.kota([C[0] - ID / 2 * s, C[1]], [C[0] + ID / 2 * s, C[1]], 0, `ID ${f(ID)}`);
      V.kota([C[0] - OD / 2 * s, C[1] + OD / 2 * s + 6], [C[0] + OD / 2 * s, C[1] + OD / 2 * s + 6], 0, `Ø ${f(OD, 1)}`);
      for (const sg of [-1, 1]) V.L([[C[0] + sg * OD / 2 * s, C[1] + 0.8], [C[0] + sg * OD / 2 * s, C[1] + OD / 2 * s + 7.6]], 0.18);
      // průřez A–A
      const sP = MERITKA.find(x => x <= Math.max(s * 2, 4) && cs * x <= 30) || 4, Cp = [C[0] + OD / 2 * s + 32, C[1]];
      V.T(Cp[0] - 8, okno.y0, `${t('Průřez')} (M ${nazevM(sP)})`, 2.8, 'l', 0, { tl: true });
      V.P([kruh(Cp, cs / 2 * sP, 40)], '#5b5b5b'); V.L(kruh(Cp, cs / 2 * sP, 40), 0.5, true); V.kriz(Cp, cs / 2 * sP);
      V.kota([Cp[0] - cs / 2 * sP, Cp[1] + cs / 2 * sP + 6], [Cp[0] + cs / 2 * sP, Cp[1] + cs / 2 * sP + 6], 0, `Ø ${f(cs, 1)}`);
      for (const sg of [-1, 1]) V.L([[Cp[0] + sg * cs / 2 * sP, Cp[1] + 0.8], [Cp[0] + sg * cs / 2 * sP, Cp[1] + cs / 2 * sP + 7.6]], 0.18);
      poznamka = t('Kroužek leží v drážce kolem obou čelistí za osou kloubu; v drážce je natažený – stahuje čelisti k sobě.');
      radky = [[t('Vnitřní průměr ID'), `${f(ID)} mm`], [t('Průřez'), `Ø ${f(cs, 1)} mm`], [t('Doporučeno'), `${f(g.doporuc)} × ${f(cs, 1)} mm`],
        [t('Obvod drážky'), `${f(g.obvod, 0)} mm`], [t('Hloubka drážky'), `${f(g.gd, 2)} mm`], [t('Materiál'), 'NBR 70 Shore A'], ...mechRadky()];
    }

    /* --- váleček / trubička z TPU */
    function tpu() {
      const v = o.tpu, D = v.D, Di = v.Di, h0 = v.h0;
      s = meritkoPro(2 * D + 40, h0 + 16, okno.x1 - okno.x0 - 40, okno.y1 - okno.y0 - 50, 6);
      V.T(okno.x0, okno.y0, `${t('Váleček z TPU')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const x0 = okno.x0 + 24, yD = okno.y0 + 16 + h0 * s;
      V.P([[[x0, yD], [x0 + D * s, yD], [x0 + D * s, yD - h0 * s], [x0, yD - h0 * s]]], BARVY.pruzina);
      V.L([[x0, yD], [x0 + D * s, yD], [x0 + D * s, yD - h0 * s], [x0, yD - h0 * s]], 0.5, true);
      if (Di > 0.3) for (const sg of [-1, 1]) V.L([[x0 + (D / 2 + sg * Di / 2) * s, yD], [x0 + (D / 2 + sg * Di / 2) * s, yD - h0 * s]], 0.25, false, 'c');
      V.L([[x0 + D / 2 * s, yD + 2], [x0 + D / 2 * s, yD - h0 * s - 2]], 0.18, false, 'o');
      V.kota([x0 - 7, yD], [x0 - 7, yD - h0 * s], 0, f(h0, 1));
      for (const y of [yD, yD - h0 * s]) V.L([[x0 - 0.8, y], [x0 - 8.6, y]], 0.18);
      V.kota([x0, yD + 7], [x0 + D * s, yD + 7], 0, `Ø ${f(D, 1)}`);
      for (const x of [x0, x0 + D * s]) V.L([[x, yD + 0.8], [x, yD + 8.6]], 0.18);
      const C = [x0 + D * s + 22 + D / 2 * s, yD - h0 * s / 2];
      V.P(Di > 0.3 ? [kruh(C, D / 2 * s, 48), kruh(C, Di / 2 * s, 48)] : [kruh(C, D / 2 * s, 48)], BARVY.pruzina);
      V.L(kruh(C, D / 2 * s, 48), 0.5, true); if (Di > 0.3) { V.L(kruh(C, Di / 2 * s, 48), 0.5, true); V.kota([C[0] - Di / 2 * s, C[1]], [C[0] + Di / 2 * s, C[1]], 0, `Ø ${f(Di, 1)}`); }
      V.kriz(C, D / 2 * s);
      poznamka = t('Tiskne se ve stoje z TPU 95A; v kolíčku je stlačený mezi dny jamek obou rukojetí.');
      radky = [[t('Průměr'), `Ø ${f(D, 1)} mm`], [t('Otvor'), Di > 0.3 ? `Ø ${f(Di, 1)} mm` : t('plný')], [t('Výška volná'), `${f(h0, 1)} mm`],
        [t('Výška v kolíčku'), `${f(v.vyska, 1)} mm`], [t('Předpětí'), `${f(v.predpeti, 1)} mm`], [t('Jamky Ø'), `${f(2 * v.rJamky, 1)} mm`], ...mechRadky()];
    }

    /* --- tištěné pružiny: detail profilu v okolí s rameny (tence) */
    function tistena() {
      const polys = m.rezy.dalsi.filter(x => x.druh === 'pruzina').flatMap(x => x.polygony);
      let b = mez(prm && m.rezy.volny ? [...polys, ...m.rezy.volny.oblouk] : polys);
      if (!Number.isFinite(b[0])) b = [o.xp - 10, -10, o.xp + 10, 10];
      const okr = 4, R = [b[0] - okr, b[1] - okr, b[2] + okr, b[3] + okr];
      s = meritkoPro(R[2] - R[0], R[3] - R[1], okno.x1 - okno.x0 - 36, okno.y1 - okno.y0 - 44, 6);
      V.T(okno.x0, okno.y0, `${t('Detail pružiny v kolíčku')} (M ${nazevM(s)})`, 2.8, 'l', 0, { tl: true });
      const X = pohled(s, okno.x0 + 18 + (okno.x1 - okno.x0 - 36 - (R[2] - R[0]) * s) / 2 - R[0] * s, okno.y0 + 12 + R[3] * s);
      // okolí: ramena tenkými čarami oříznutými na okno detailu
      for (const P of [...m.rezy.horni, ...m.rezy.dolni]) for (let i = 0; i < P.length; i++) {
        const u = orez(P[i], P[(i + 1) % P.length], R);
        if (u) V.L(u.map(X), 0.25, false, undefined, '#8a8a8a');
      }
      const Pp = polys.map(P => P.map(X));
      V.P(Pp, BARVY.pruzina);
      for (const q of Pp) V.L(q, 0.5, true);
      // přesmyknutý: tisková (volná) poloha oblouku a ramene s dolní čelistí čárkovaně
      if (prm && m.rezy.volny) for (const P of [...m.rezy.volny.oblouk, ...m.rezy.volny.dolni]) for (let i = 0; i < P.length; i++) {
        const u = orez(P[i], P[(i + 1) % P.length], R);
        if (u) V.L(u.map(X), 0.3, false, 'c', BARVY.popis);
      }
      V.L([X([R[0], 0]), X([R[2], 0])], 0.18, false, 'o');
      if (o.xp > R[0] && o.xp < R[2] && !prm) V.kriz(X([o.xp, 0]), (o.kloub ? o.kloub.rDiraU : 1.5) * s);
      // rozměry obálky
      const yK = X([0, b[1]])[1] + 8, xK = X([b[2], 0])[0] + 8;
      V.kota([X([b[0], 0])[0], yK], [X([b[2], 0])[0], yK], 0, f(b[2] - b[0], 1));
      V.kota([xK, X([0, b[1]])[1]], [xK, X([0, b[3]])[1]], 0, f(b[3] - b[1], 1));
      for (const x of [b[0], b[2]]) V.L([[X([x, 0])[0], X([0, b[1]])[1] + 0.8], [X([x, 0])[0], yK + 1.6]], 0.18);
      for (const y of [b[1], b[3]]) V.L([[X([b[2], 0])[0] + 0.8, X([0, y])[1]], [xK + 1.6, X([0, y])[1]]], 0.18);
      // poloha od osy kloubu
      if (o.xp < b[0] - 0.5 && !prm) {
        V.kota([X([o.xp, 0])[0], yK + 6.5], [X([b[0], 0])[0], yK + 6.5], 0, f(b[0] - o.xp, 1), { textPred: true });
        V.L([[X([o.xp, 0])[0], X([o.xp, 0])[1] + 2], [X([o.xp, 0])[0], yK + 8.1]], 0.18, false, 'o');
      }
      const tl = (Q, S, txt) => V.odkaz(X(Q), [X(Q)[0] + S[0], X(Q)[1] + S[1]], txt, { vlevo: S[0] < 0 });
      const mat = K.MATERIALY[p.tisk.material].nazev;
      if (p.pruzina === 'omega' && o.oko) {
        const q = o.oko;
        tl([o.xp + q.R, 0], [10, -12], `R ${f(q.R)} · t = ${f(q.t, 2)}`);
        tl([o.xp - q.R + q.t, 0.5], [-8, -16], `${t('mezera')} ${f(q.mezera, 2)}`);
        radky = [[t('Poloměr oka R'), `${f(q.R)} mm`], [t('Tloušťka t'), `${f(q.t, 2)} mm`], [t('Mezera při tisku'), `${f(q.mezera, 2)} mm`], [t('Šířka'), `${f(o.W)} mm`], [t('Materiál'), mat]];
        poznamka = t('Celý kolíček je jeden výtisk; uvnitř oka se o sebe opírají dva hroty (opěrný bod).');
      } else if (p.pruzina === 'jazycek' && o.jazyk) {
        const q = o.jazyk;
        V.kota(X([q.xr, q.yKontakt + 2.5]), X([q.xk, q.yKontakt + 2.5]), 0, `${f(q.L)}`);
        tl([(q.xr + q.xk) / 2, q.y0 + (q.yKontakt - q.y0) / 2], [-6, 14], `t = ${f(q.t, 2)}`);
        radky = [[t('Délka jazýčku'), `${f(q.L)} mm`], [t('Tloušťka t'), `${f(q.t, 2)} mm`], [t('Předpětí'), `${f(q.predpeti, 1)} mm`],
          [t('Zúžení ke konci'), p.jazycek.zuzeni ? t('ano') : t('ne')], [t('Šířka'), `${f(o.W)} mm`], [t('Materiál'), mat]];
        poznamka = t('Jazýček je součástí dolního ramene; zevnitř tlačí na horní rukojeť.');
      } else if (p.pruzina === 'listova' && o.vpruz) {
        const q = o.vpruz;
        tl([q.xa - q.ra, 0], [-6, -14], `R ${f(q.ra, 1)}`);
        tl([q.xk, q.yu], [6, -10], `t = ${f(q.t, 2)}`);
        radky = [[t('Délka ramen'), `${f(q.L)} mm`], [t('Tloušťka t'), `${f(q.t, 2)} mm`], [t('Poloměr ohybu'), `${f(q.ra, 1)} mm`],
          [t('Předpětí'), `${f(q.predpeti, 1)} mm`], [t('Šířka'), `${f(q.ws, 1)} mm`], [t('Materiál'), mat]];
        poznamka = t('Samostatný díl vložený do kapes obou rukojetí – dá se vyměnit.');
      } else if (p.pruzina === 'meandr' && o.had) {
        const q = o.had;
        tl([q.xk + q.b / 2, (q.yu + q.yl) / 2], [8, -10], `t = ${f(q.t, 2)} · ${f(q.n)} ${t('záv.')}`);
        radky = [[t('Šířka vlny b'), `${f(q.b)} mm`], [t('Tloušťka t'), `${f(q.t, 2)} mm`], [t('Závitů'), f(q.n)], [t('Rozteč'), `${f(q.roztec, 2)} mm`],
          [t('Výška volná'), `${f(q.volna, 1)} mm`], [t('Výška v kolíčku'), `${f(q.vyska, 1)} mm`], [t('Šířka'), `${f(q.ws, 1)} mm`], [t('Materiál'), mat]];
        poznamka = t('Samostatný klikatý díl mezi rukojeťmi – měkký a s velkým zdvihem.');
      } else if (p.pruzina === 'ocka' && o.ocka) {
        const q = o.ocka;
        tl([q.xk + q.w / 2, (q.yu + q.yl) / 2], [8, -10], `t = ${f(q.t, 2)}`);
        radky = [[t('Tvar'), t(K.TVARY_OCEK[q.tvar] || q.tvar)], [t('Počet oček'), f(q.n)], [t('Šířka oka'), `${f(q.w, 1)} mm`], [t('Tloušťka t'), `${f(q.t, 2)} mm`],
          [t('Výška volná'), `${f(q.volna, 1)} mm`], [t('Výška v kolíčku'), `${f(q.vyska, 1)} mm`], [t('Předpětí'), `${f(q.predpeti, 1)} mm`], [t('Šířka'), `${f(q.ws, 1)} mm`], [t('Materiál'), mat]];
        poznamka = t('Očka nad sebou mezi rukojeťmi; ohyb se rozloží po celém obvodu.');
      } else if (p.pruzina === 'oblouk' && o.oblouk) {
        const q = o.oblouk;
        if (q.osa && q.osa.length > 8) { const Q = q.osa[Math.floor(q.osa.length * 0.55)]; tl([Q[0], Q[1]], [10, -12], `t = ${f(q.t, 2)}`); }
        radky = [[t('Tvar'), t(q.tvar)], [t('Délka ramene'), `${f(q.L, 1)} mm`], [t('Tloušťka'), `${f(q.t, 2)} mm`], [t('Nejmenší poloměr'), `${f(q.rMin, 1)} mm`],
          [t('Šířka pásu'), `${f(q.b, 1)} mm`], [t('Předpětí'), `${f(q.predpeti, 1)} mm`], [t('Rameno'), t(q.rameno)], [t('Materiál'), mat]];
        poznamka = t('Rukojeť pokračuje za koncem do oblouku; volné rameno se zevnitř opírá o druhou rukojeť.');
      } else if (prm) {
        const q = prm;
        tl([q.Xmax, q.yc], [8, -12], `t = ${f(q.t, 2)} · R ${f(q.R, 1)}`);
        radky = [[t('Tloušťka oblouku t'), `${f(q.t, 2)} mm`], [t('Poloměr ohybu R'), `${f(q.R, 1)} mm`], [t('Přesah za rukojeť'), `${f(q.a, 1)} mm`],
          [t('Délka oblouku'), `${f(q.Lob, 1)} mm`], [t('Křížení ramen'), `${f(q.Xa, 1)}–${f(q.Xb, 1)} mm`], [t('Mezera čelistí při tisku'), `${f(q.mezera, 2)} mm`],
          [t('Mezera mezi pásy'), `${f(q.vule, 2)} mm`], [t('Natočení při tisku'), `${f(-q.uhelVolny / RAD, 1)}°`], [t('Šířka'), `${f(o.W)} mm`], [t('Materiál'), mat]];
        poznamka = t('Jeden výtisk: tiskne se roztažený (čárkovaně), čelisti se pak jednou přesmyknou do stran přes sebe – oblouk se napne a tlačí je k sobě.');
      }
      radky.push(...mechRadky());
    }

    /** Úhloměr 1:1 – na papír se položí skutečná pružina: cívka na kříž, jedna noha na 0°, druhá ukáže volný úhel;
        po paprsku 0° je měřítko v mm na délku nohy. Kreslí se jen, když zbývá místo nad poznámkou. */
    function sablonaUhlu(yText, yOd, De, noha, volny) {
      // úhloměr vpravo od legendy, návod pod legendou
      const yDno = H0 - OK - 24, x0 = okno.x0 + 108, R = Math.min(64, yDno - yOd - 4, okno.x1 - x0 - 10);
      if (R < 26) return;
      const C = [x0, yDno], maxU = 90;
      V.T(okno.x0, yText + 4, `${t('Úhloměr 1 : 1 – změřte svou pružinu')}`, 2.8, 'l', 0, { tl: true });
      [t('Vytiskněte v měřítku 100 % (ověřte kontrolní úsečkou).'), t('Cívku položte na kříž, jednu nohu na čáru 0°.'), t('Druhá noha ukáže volný úhel; stupnice na 0° měří nohu od středu cívky.'),
        `${t('Tato pružina')}: ${f(volny / RAD, 1)}°, ${t('noha')} ${f(noha)} mm, Ø ${f(De, 2)} mm (${t('červeně')})`]
        .forEach((q, i) => V.T(okno.x0, yText + 9 + i * 3.7, q, 2.3, 'l', 0, { c: BARVY.popis }));
      kresliUhlomer(V, C, R, maxU, De, volny);
    }

    if (druh.kov && o.drat) kreslic.kov();
    else if (kreslic[p.pruzina] && (o.vinuta || o.dratU || o.pasek || o.guma || o.tpu) && !((o.vinuta || o.dratU || o.pasek || o.guma || o.tpu).chybi)) kreslic[p.pruzina]();
    else tistena();
    if (poznamka) {
      // poznámka pod výkresem, zalomená
      const slova = poznamka.split(' '), radkyP = [];
      let r = '';
      for (const w of slova) { if ((r + ' ' + w).length > 110) { radkyP.push(r); r = w; } else r = r ? r + ' ' + w : w; }
      if (r) radkyP.push(r);
      radkyP.forEach((q, i) => V.T(OK + 5, H0 - OK - 16 - (radkyP.length - 1 - i) * 3.6, q, 2.5, 'l', 0, { c: BARVY.popis }));
    }
    let y = tabulka(V, OK + 8, t('Rozměry a mechanika'), radky.slice(0, 26), { rv: 3.75 });
    const yR = razitko(V, meta, p, 2, 2, nazevM(s), `${t('Pružina')} – ${t(druh.nazev)}`);
    if (y > yR) V.T(PRAVY, yR - 2, '…', 2.4);
    kontrolniUsecka(V);
    return { W: W0, H: H0, prvky: V.prvky, nazev: 'pruzina' };
  }

  /* ========== živý náhled změřené pružiny (dialog „Mám pružinu“) ==========
     nahledPruzinky(druh, h, {uzky}) → {W, H, prvky, info, varovani}; h = {cesta: hodnota} jako pole dialogu
     (kov.drat, kov.prumer, kov.zavitu, kov.noha, kov.volnyUhel · tlacna.* · pasek.tloustka, pasek.sirka, pasekCelkem ·
     gumicka.prurez, gumicka.vnitrni · dratU.drat). Pohledy vedle sebe (uzky: pod sebou), každý v normalizovaném měřítku. */
  function nahledPruzinky(druh, h, opt = {}) {
    const V = novyList('nahled'), panely = [], info = [], varovani = [];
    // panel: model v mm (bb = [x0, y0, x1, y1], y nahoru), okraje výkresu na kóty [vlevo, vpravo, nahoře, dole] v mm výkresu
    const panel = (nadpis, bb, okr, kresli, o2 = {}) => panely.push(Object.assign({ nadpis, bb, okr, kresli, max: 10, vaha: 1 }, o2));
    const drat = (V2, b, sir, c = BARVY.drat, dd) => V2.L(b, Math.max(0.35, sir), false, dd, c);

    if (druh === 'kov_drevo' || druh === 'kov_plast' || druh === 'kov_trmen') {
      const d = h['kov.drat'], De = h['kov.prumer'], n = h['kov.zavitu'], noha = h['kov.noha'], vu = h['kov.volnyUhel'];
      const Dm = De - d, Di = De - 2 * d, a = vu * RAD / 2, Lt = Math.sqrt(Math.max(0, noha * noha - Dm * Dm / 4)), Lb = (n + 1) * d;
      // nohy tečně z cívky: horní odchází z horní strany, dolní z dolní; konec nohy je ve vzdálenosti „noha“ od středu
      const nohy = [1, -1].map(sg => {
        const u = [Math.cos(sg * a), Math.sin(sg * a)], zac = [Dm / 2 * Math.cos(sg * a + sg * Math.PI / 2), Dm / 2 * Math.sin(sg * a + sg * Math.PI / 2)];
        return { u, zac, kon: [zac[0] + Lt * u[0], zac[1] + Lt * u[1]] };
      });
      const sirokyUhel = Math.abs(vu) >= 30, rU = sirokyUhel ? Math.max(De / 2 + 1.5, 0.6 * noha) : noha + 1.5;
      const bbA = mez([kruh([0, 0], De / 2 + 0.5, 24), ...nohy.map(q => [q.zac, q.kon]), [[rU, 0], [rU * Math.cos(a), rU * Math.sin(a)], [rU * Math.cos(a), -rU * Math.sin(a)]]]);
      panel('V ose cívky', bbA, [16, sirokyUhel ? 4 : 13, 8, 4], (V2, X, s) => {
        const C = X([0, 0]);
        V2.P([kruh(C, De / 2 * s, 64), kruh(C, Di / 2 * s, 64)], BARVY.kov);
        V2.L(kruh(C, De / 2 * s, 64), 0.4, true); V2.L(kruh(C, Di / 2 * s, 64), 0.4, true);
        V2.kriz(C, De / 2 * s);
        for (const q of nohy) drat(V2, [X(q.zac), X(q.kon)], d * s);
        V2.kotaUhlu(C, rU * s, -Math.abs(a), Math.abs(a), `${f(vu, Math.abs(vu) < 10 ? 1 : 0)}°`, sirokyUhel ? { a: 0, rt: 1.2 } : { a: 0, rt: 1.5 });
        V2.kota(C, X(nohy[vu < 0 ? 1 : 0].kon), 4.5, f(noha));   // zkřížené nohy: kóta u nohy, která končí nahoře
        V2.kota(X([0, -De / 2]), X([0, De / 2]), De / 2 * s + 6, `Ø ${f(De, 2)}`);
      }, { vaha: 1.25, vyska: 1.35 });
      const bbB = [-3.5, -De / 2 - 2.5, Lb + 3.5, De / 2 + 2.5];
      panel('Bokorys cívky', bbB, [3, 14, 10, 13], (V2, X, s) => {
        const r = d / 2, zav = Math.max(1, Math.round(n * 2) / 2), horni = [], dolni = [];
        for (let i = 0; i <= Math.ceil(zav); i++) { const x = r + i * d; if (x <= Lb - r + 1e-6) horni.push(x); }
        for (let i = 0; i < horni.length; i++) { const x = Math.min(Lb - r, horni[i] + d / 2); if (i < Math.floor(zav) || x <= Lb - r) dolni.push(x); }
        V2.L([X([-3, 0]), X([Lb + 3, 0])], 0.18, false, 'o');
        for (let i = 0; i < Math.min(horni.length, dolni.length); i++) drat(V2, [X([horni[i], Dm / 2]), X([dolni[i], -Dm / 2])], d * s, '#7d8792');
        for (const x of horni) V2.P([kruh(X([x, Dm / 2]), r * s, 20)], BARVY.drat);
        for (const x of dolni) V2.P([kruh(X([x, -Dm / 2]), r * s, 20)], BARVY.drat);
        drat(V2, [X([horni[0], Dm / 2]), X([horni[0] - 3, Dm / 2 + 2])], d * s);
        drat(V2, [X([dolni[dolni.length - 1], -Dm / 2]), X([dolni[dolni.length - 1] + 3, -Dm / 2 - 2])], d * s);
        V2.kota(X([0, -De / 2]), X([Lb, -De / 2]), -6, f(Lb, 1));
        V2.kota(X([Lb, -De / 2]), X([Lb, De / 2]), -(3.2 * s + 4), `Ø ${f(De, 2)}`);
        const Q = X([horni[Math.min(1, horni.length - 1)], Dm / 2 + r]);
        V2.odkaz(Q, [Q[0] + 3, X([0, De / 2 + 2.5])[1] - 4], `${t('drát')} Ø ${f(d, 2)}`, { vlevo: false });
        V2.T((X([0, 0])[0] + X([Lb, 0])[0]) / 2, X([0, -De / 2])[1] + 12.5, `${f(n)} ${t('záv.')}`, 2.4, 'c', 0, { c: BARVY.popis });
      });
      info.push(`${t('vnitřní')} Ø ${f(Di, 2)} mm`, `${t('střední')} Ø ${f(Dm, 2)} mm`, `${t('index C = Dm/d')} ${f(Dm / d, 1)}`, `${t('délka cívky')} ${f(Lb, 1)} mm`,
        t('noha se měří od středu cívky'));
      if (Dm / d < 3) varovani.push(t('Index C je pod 3 – drát je na tak malou cívku nezvykle tlustý; zkontrolujte průměry.'));
      if (noha < De / 2 + 2) varovani.push(t('Noha je kratší než poloměr cívky – měří se od středu cívky ke konci nohy.'));
    } else if (druh === 'tlacna') {
      const d = h['tlacna.drat'], De = h['tlacna.prumer'], L0 = h['tlacna.delka'], n = h['tlacna.zavitu'];
      const Dm = De - d, Di = De - 2 * d, Ls = (n + 2) * d, Ld = Math.max(L0, Ls);
      panel('Bokorys – volná pružina', [0, -De / 2, Ld, De / 2], [15, 3, 10, 14], (V2, X, s) => {
        const zav = n + 2, kroku = Math.ceil(zav * 32), sir = Math.max(0.35, d * s);
        let usek = [], vpredu = null;
        const flush = () => { if (usek.length > 1) V2.L(usek, vpredu ? sir : sir * 0.8, false, undefined, vpredu ? BARVY.drat : '#a9b0b8'); usek = []; };
        for (let i = 0; i <= kroku; i++) {
          const u = i / kroku, fi = 2 * Math.PI * zav * u, uu = zav <= 2 ? u : Math.min(1, Math.max(0, (u * zav - 1) / (zav - 2)));
          const q = [d / 2 + (Ld - d) * uu, Dm / 2 * Math.cos(fi)], vp = Math.sin(fi) >= 0;
          if (vp !== vpredu) { if (usek.length) { const z = usek[usek.length - 1]; flush(); usek = [z]; } vpredu = vp; }
          usek.push(X(q));
        }
        flush();
        V2.L([X([-2, 0]), X([Ld + 2, 0])], 0.18, false, 'o');
        V2.kota(X([0, -De / 2]), X([Ld, -De / 2]), -6, `L0 = ${f(L0)}`);
        V2.kota(X([0, -De / 2]), X([0, De / 2]), 6, `Ø ${f(De, 2)}`);
        const Q = X([Ld * 0.55, De / 2]);
        V2.odkaz(Q, [Q[0] + 3, Q[1] - 5], `${t('drát')} Ø ${f(d, 2)}`, { vlevo: false });
        V2.T((X([0, 0])[0] + X([Ld, 0])[0]) / 2, X([0, -De / 2])[1] + 13, `${f(n)} ${t('činných')} + 2 ${t('dosednuté závity')}`, 2.4, 'c', 0, { c: BARVY.popis });
      }, { vaha: 1.6, max: 6 });
      panel('V ose', [-De / 2, -De / 2, De / 2, De / 2], [3, 3, 3, 11], (V2, X, s) => {
        const C = X([0, 0]);
        V2.P([kruh(C, De / 2 * s, 64), kruh(C, Math.max(0.1, Di / 2) * s, 64)], BARVY.kov);
        V2.L(kruh(C, De / 2 * s, 64), 0.4, true); V2.L(kruh(C, Math.max(0.1, Di / 2) * s, 64), 0.4, true);
        V2.kriz(C, De / 2 * s);
        V2.kota(X([-De / 2, 0]), X([De / 2, 0]), -(De / 2 * s + 6), `Ø ${f(De, 2)}`);
        V2.kota(X([-Di / 2, 0]), X([Di / 2, 0]), 0, `Ø ${f(Di, 2)}`);
      }, { vaha: 0.7 });
      info.push(`${t('stoupání')} ≈ ${f((L0 - 3 * d) / Math.max(1, n), 2)} mm`, `${t('na doraz')} Ls ${f(Ls, 1)} mm`, `${t('zdvih')} ${f(Math.max(0, L0 - Ls), 1)} mm`, `${t('index C = Dm/d')} ${f(Dm / d, 1)}`);
      if (L0 <= Ls * 1.05) varovani.push(t('Volná délka je skoro stejná jako závity na sobě (Ls) – zkontrolujte délku nebo počet závitů.'));
      if (Dm / d < 3) varovani.push(t('Index C je pod 3 – drát je na tak malou pružinu nezvykle tlustý; zkontrolujte průměry.'));
    } else if (druh === 'pasek') {
      const tl = h['pasek.tloustka'], b0 = h['pasek.sirka'], Lc = h['pasekCelkem'], b = b0 > 0 ? b0 : 10;
      panel('Pohled shora', [0, -b / 2, Lc, b / 2], [3, 14, 3, 11], (V2, X, s) => {
        const obr = [X([0, -b / 2]), X([Lc, -b / 2]), X([Lc, b / 2]), X([0, b / 2])];
        if (b0 > 0) V2.P([obr], BARVY.kov);
        V2.L(obr, 0.4, true, b0 > 0 ? undefined : 'c');
        V2.kota(X([0, -b / 2]), X([Lc, -b / 2]), -6, f(Lc));
        if (b0 > 0) V2.kota(X([Lc, -b / 2]), X([Lc, b / 2]), -6, f(b, 1));
        else V2.T(X([Lc / 2, 0])[0], X([0, 0])[1] + 1, t('šířka podle kolíčku'), 2.4, 'c', 0, { c: BARVY.popis });
      }, { vaha: 1.5, max: 6 });
      // průřez: šířka v měřítku, tloušťka zvětšená, aby byla vidět
      panel('Průřez', [-b / 2, -b / 4, b / 2, b / 4], [3, 15, 3, 3], (V2, X, s) => {
        const C = X([0, 0]), hT = Math.min(b / 2 * s, Math.max(tl * s, 2.5)), kr = hT / (tl * s);
        const obr = [[C[0] - b / 2 * s, C[1] - hT / 2], [C[0] + b / 2 * s, C[1] - hT / 2], [C[0] + b / 2 * s, C[1] + hT / 2], [C[0] - b / 2 * s, C[1] + hT / 2]];
        V2.P([obr], BARVY.kov); V2.L(obr, 0.4, true);
        V2.kota(obr[1], obr[2], -5, `t ${f(tl, 2)}`);
        if (kr >= 1.5) V2.T(C[0], C[1] + hT / 2 + 5, `${t('tloušťka zvětšena')} ${f(kr, 0)}×`, 2.2, 'c', 0, { c: BARVY.popis });
      });
      info.push(t('pásek se zkrátí na délku, kterou kolíček potřebuje'));
      if (!(b0 > 0)) info.push(t('šířku zadejte, pokud pásek máte – jinak ji určí kolíček'));
    } else if (druh === 'gumicka') {
      const cs = h['gumicka.prurez'], ID = h['gumicka.vnitrni'], OD = ID + 2 * cs;
      panel('O‑kroužek volný', [-OD / 2, -OD / 2, OD / 2, OD / 2], [3, 3, 3, 11], (V2, X, s) => {
        const C = X([0, 0]);
        V2.P([kruh(C, OD / 2 * s, 72), kruh(C, ID / 2 * s, 72)], '#5b5b5b');
        V2.L(kruh(C, OD / 2 * s, 72), 0.4, true); V2.L(kruh(C, ID / 2 * s, 72), 0.4, true);
        V2.kriz(C, OD / 2 * s);
        V2.kota(X([-ID / 2, 0]), X([ID / 2, 0]), 0, `ID ${f(ID, 1)}`);
        V2.kota(X([-OD / 2, 0]), X([OD / 2, 0]), -(OD / 2 * s + 6), `Ø ${f(OD, 1)}`);
      }, { vaha: 1.3, max: 5 });
      panel('Průřez gumy', [-cs / 2, -cs / 2, cs / 2, cs / 2], [3, 3, 3, 11], (V2, X, s) => {
        const C = X([0, 0]);
        V2.P([kruh(C, cs / 2 * s, 40)], '#5b5b5b'); V2.L(kruh(C, cs / 2 * s, 40), 0.4, true); V2.kriz(C, cs / 2 * s);
        V2.kota(X([-cs / 2, 0]), X([cs / 2, 0]), -(cs / 2 * s + 6), `Ø ${f(cs, 1)}`);
      }, { vaha: 0.7 });
      info.push(`${t('obvod ve středu průřezu')} ${f(Math.PI * (ID + cs), 0)} mm`, `${t('gumička naplocho')} ≈ ${f(Math.PI * ID / 2, 0)} mm`);
    } else if (druh === 'dratU') {
      const d = h['dratU.drat'], ra = Math.max(1.5, 1.6 * d), Lr = 24;
      panel('U sponka (tvar navrhne stránka)', [-ra - d, -ra - d, Lr, ra + d], [3, 3, 3, 9], (V2, X, s) => {
        const osa = [];
        for (let i = 0; i <= 24; i++) { const fi = Math.PI / 2 + Math.PI * i / 24; osa.push([ra * Math.cos(fi), ra * Math.sin(fi)]); }
        drat(V2, [[Lr, ra], ...osa, [Lr, -ra]].map(X), d * s, '#9aa3ad');
        V2.L([X([-ra - 2, 0]), X([Lr + 1, 0])], 0.18, false, 'o');
        V2.T(X([Lr / 2, 0])[0], X([0, -ra - d])[1] + 6, t('délku ramínek a ohyb dopočítá návrh'), 2.3, 'c', 0, { c: BARVY.popis });
      }, { vaha: 1.4, max: 4 });
      panel('Průřez drátu', [-d / 2, -d / 2, d / 2, d / 2], [3, 3, 3, 11], (V2, X, s) => {
        const C = X([0, 0]);
        V2.P([kruh(C, d / 2 * s, 40)], BARVY.drat); V2.kriz(C, d / 2 * s);
        V2.kota(X([-d / 2, 0]), X([d / 2, 0]), -(d / 2 * s + 6), `Ø ${f(d, 2)}`);
      }, { vaha: 0.6 });
      info.push(t('pružinová ocel; drát z ramínka nebo sponky na papír je měkký'));
    }

    // rozvržení: pohledy vedle sebe (nebo pod sebou) a v každém normalizované měřítko
    const uzky = !!opt.uzky, W = uzky ? 96 : 160, Hp = uzky ? 58 : 64, NAD = 6;
    const vahy = panely.reduce((a, q) => a + q.vaha, 0);
    let x = 0, y = 0;
    panely.forEach((q, i) => {
      const bw = uzky ? W : W * q.vaha / vahy, bh = uzky ? Hp * (q.vyska || 1) : Hp, bx = uzky ? 0 : x, by = uzky ? y : 0; x += bw; y += bh;
      const [l, r, tt, bo] = q.okr, sw = q.bb[2] - q.bb[0], sh = q.bb[3] - q.bb[1];
      const s = meritkoPro(sw, sh, bw - l - r - 2, bh - NAD - tt - bo - 1, q.max);
      const ox = bx + l + (bw - l - r - sw * s) / 2, oy = by + NAD + tt + (bh - NAD - tt - bo - sh * s) / 2;
      const X = m2 => [ox + (m2[0] - q.bb[0]) * s, oy + (q.bb[3] - m2[1]) * s];
      V.T(bx + 2, by + 4.2, `${t(q.nadpis)}  M ${nazevM(s)}`, 2.5, 'l', 0, { tl: true });
      if (i && !uzky) V.L([[bx, 2], [bx, bh - 2]], 0.15, false, 'c', '#bbbbbb');
      if (i && uzky) V.L([[2, by], [W - 2, by]], 0.15, false, 'c', '#bbbbbb');
      q.kresli(V, X, s);
    });
    return { W, H: uzky ? y : Hp, prvky: V.prvky, info, varovani };
  }

  function listy(p, o, m, meta = {}) {
    const out = [listKolicek(p, o, m, meta)];
    out.push(listPruzina(p, o, m, meta));
    return out;
  }

  /* ---------- výstup: SVG a PDF ---------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const VZORY = { c: s => [s * 6 + 1.2, s * 4 + 0.8], o: s => [s * 22 + 4, 1, 0.5, 1] };
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'p') s += `<path d="${e.polys.map(P => 'M' + P.map(q => n3(q[0]) + ' ' + n3(q[1])).join('L') + 'Z').join('')}" fill="${e.f}" fill-rule="evenodd" stroke="none"/>`;
      else if (e.t === 'l') {
        const da = e.d ? ` stroke-dasharray="${VZORY[e.d](e.s).map(n3).join(' ')}"` : '';
        s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="${e.c || '#000'}" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${da}/>`;
      } else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="${e.c || '#000'}"${e.tl ? ' font-weight="bold"' : ''}${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/[·…]/g, '-').replace(/≈/g, '~').replace(/‑/g, '-');
  const rgb = h => { const x = parseInt(String(h || '#000').slice(1), 16); return [(x >> 16) & 255, (x >> 8) & 255, x & 255]; };
  function pdf(jsPDF, vse, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'bold'); uni = true; } catch (e) { uni = false; } }
    doc.setProperties({ title: opt.nazev || 'Výkres kolíčku', creator: 'Kolíčky – výkres' });
    (Array.isArray(vse) ? vse : [vse]).forEach((v, i) => {
      if (i) doc.addPage('a4', 'l');
      doc.setFont(uni ? 'LS' : 'helvetica', 'normal');
      for (const e of v.prvky) {
        if (e.t === 'p') {
          doc.setFillColor(...rgb(e.f));
          for (const P of e.polys) { doc.moveTo(P[0][0], P[0][1]); for (let k = 1; k < P.length; k++) doc.lineTo(P[k][0], P[k][1]); doc.close(); }
          doc.fillEvenOdd();
          continue;
        }
        if (e.t === 'txt') {
          const s = uni ? e.txt : bezDiakritiky(e.txt);
          doc.setFont(uni ? 'LS' : 'helvetica', e.tl && !uni ? 'bold' : 'normal');
          doc.setTextColor(...rgb(e.c || '#000'));
          doc.setFontSize(e.h / 0.3528);
          const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * RAD;
          doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
          continue;
        }
        doc.setDrawColor(...rgb(e.c || '#000'));
        doc.setLineWidth(e.s); doc.setLineCap('round'); doc.setLineJoin('round');
        if (e.d) doc.setLineDashPattern(VZORY[e.d](e.s), 0);
        if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
        else { const seg = []; for (let k = 1; k < e.b.length; k++) seg.push([e.b[k][0] - e.b[k - 1][0], e.b[k][1] - e.b[k - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
        if (e.d) doc.setLineDashPattern([], 0);
      }
    });
    return doc;
  }

  const API = { listy, mericiList, nahledPruzinky, svg, pdf, MERITKA };
  if (uzel) module.exports = API; else window.KOLICKY_VYK = API;
})();
