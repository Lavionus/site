/* Pracovní stůl: přepis vedle snímku – data a geometrie bez DOM (prohlížeč: window.MATRIKY_STUL, node: require).
   Místo pole na snímku r = [x, y, šířka, výška] v bodech původního obrázku, takže nezávisí na zvětšení ani otočení. */
(function (koren) {
'use strict';
const VERZE = 1;
const id = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const st = (s, max) => (typeof s === 'string' || typeof s === 'number' ? String(s).replace(/\r\n?/g, '\n').slice(0, max || 300) : '');
const cislo = (x, od, do_, jinak) => (typeof x === 'number' && isFinite(x) ? Math.min(do_, Math.max(od, x)) : jinak);
const UPRAVY = { jas: 0, kontrast: 0, gama: 1, cerna: 0, bila: 255, inverze: false, seda: false };
const RUBRIKY = {
  N: ['Datum narození a křtu', 'Místo a číslo domu', 'Dítě', 'Otec', 'Matka', 'Kmotři', 'Křtící kněz a poznámky'],
  O: ['Datum', 'Ženich', 'Nevěsta', 'Rodiče ženicha', 'Rodiče nevěsty', 'Svědkové', 'Oddávající a poznámky'],
  Z: ['Datum úmrtí a pohřbu', 'Místo a číslo domu', 'Zemřelý', 'Věk', 'Příčina smrti', 'Kdo zaopatřil a pohřbil', 'Poznámky'],
};
/* tabulky bez prototypu: klíč „constructor“ ze souboru nebo z úložiště v nich není */
Object.setPrototypeOf(RUBRIKY, null);
const novePole = (nazev, text, r) => ({ id: id('f'), nazev: nazev || '', text: text || '', r: r || null });
const novySnimek = o => ({ format: 'matriky-snimek', v: VERZE, id: id('n'), nazev: 'Snímek', vytvoreno: new Date().toISOString(), zmeneno: new Date().toISOString(), w: 0, h: 0, bajtu: 0, druh: 'N', rok: '', zdroj: '', pozn: '', uprava: { ...UPRAVY }, otoceni: 0, jemne: 0, pole: [], ukazka: false, ...o });

/* obdélník do mezí obrázku; null, když nemá smysl */
function omez(r, w, h) {
  if (!Array.isArray(r) || r.length !== 4 || !r.every(x => typeof x === 'number' && isFinite(x))) return null;
  let [x, y, a, b] = r; if (a < 0) { x += a; a = -a; } if (b < 0) { y += b; b = -b; }
  const x2 = Math.min(w, x + a), y2 = Math.min(h, y + b); x = Math.max(0, x); y = Math.max(0, y);
  return x2 - x >= 2 && y2 - y >= 2 ? [x, y, x2 - x, y2 - y].map(n => Math.round(n)) : null;
}
/* cokoli → platný snímek (bez obrazových dat); výjimka, když to snímek není */
function normalizuj(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.pole) || !(s.w > 0 && s.h > 0)) throw new Error('Soubor není přepis se snímkem.');
  if (+s.v > VERZE) throw new Error('Soubor je z novější verze stránky, obnovte ji a zkuste to znovu.');
  const n = novySnimek({ id: st(s.id, 60) || id('n'), nazev: st(s.nazev, 120).trim() || 'Snímek', vytvoreno: st(s.vytvoreno, 40) || new Date().toISOString(), zmeneno: st(s.zmeneno, 40) || new Date().toISOString(), w: Math.round(s.w), h: Math.round(s.h), bajtu: cislo(s.bajtu, 0, 1e10, 0), druh: RUBRIKY[s.druh] ? s.druh : 'N', rok: /^\d{3,4}$/.test(st(s.rok)) ? st(s.rok) : '', zdroj: st(s.zdroj, 1000), pozn: st(s.pozn, 5000), otoceni: [0, 90, 180, 270].includes(s.otoceni) ? s.otoceni : 0, jemne: cislo(s.jemne, -15, 15, 0), ukazka: s.ukazka === true });
  const u = s.uprava && typeof s.uprava === 'object' ? s.uprava : {};
  n.uprava = { jas: cislo(u.jas, -100, 100, 0), kontrast: cislo(u.kontrast, -100, 100, 0), gama: cislo(u.gama, 0.2, 5, 1), cerna: cislo(u.cerna, 0, 254, 0), bila: cislo(u.bila, 1, 255, 255), inverze: u.inverze === true, seda: u.seda === true };
  if (n.uprava.bila <= n.uprava.cerna) { n.uprava.cerna = 0; n.uprava.bila = 255; }
  const ids = new Set();
  n.pole = s.pole.filter(p => p && typeof p === 'object').slice(0, 500).map(p => { const x = { id: st(p.id, 60) || id('f'), nazev: st(p.nazev, 120), text: st(p.text, 20000), r: omez(p.r, n.w, n.h) }; while (ids.has(x.id)) x.id = id('f'); ids.add(x.id); return x; });
  return n;
}
const upraveno = u => Object.keys(UPRAVY).some(k => u[k] !== UPRAVY[k]);

/* ---------- geometrie: snímek se otáčí kolem středu, pohled {x, y, z} říká, kde je střed snímku na plátně a kolikrát je zvětšený ---------- */
const uhel = s => ((s.otoceni || 0) + (s.jemne || 0)) * Math.PI / 180;
function naPlatno(s, p, x, y) { const a = uhel(s), c = Math.cos(a), i = Math.sin(a), dx = (x - s.w / 2) * p.z, dy = (y - s.h / 2) * p.z; return [p.x + dx * c - dy * i, p.y + dx * i + dy * c]; }
function naSnimek(s, p, X, Y) { const a = uhel(s), c = Math.cos(a), i = Math.sin(a), dx = (X - p.x) / p.z, dy = (Y - p.y) / p.z; return [dx * c + dy * i + s.w / 2, -dx * i + dy * c + s.h / 2]; }
/* rozměr otočeného snímku */
function obrys(s) { const a = uhel(s), c = Math.abs(Math.cos(a)), i = Math.abs(Math.sin(a)); return [s.w * c + s.h * i, s.w * i + s.h * c]; }
function celySnimek(s, W, H, okraj) { const [a, b] = obrys(s), o = okraj ?? 8; return { x: W / 2, y: H / 2, z: Math.max(0.005, Math.min((W - 2 * o) / a, (H - 2 * o) / b)) }; }
/* zvětšení tak, aby bod pod prstem zůstal na místě */
function zvetsi(s, p, X, Y, krat, min) { const z = Math.min(12, Math.max(min || 0.01, p.z * krat)), k = z / p.z; return { x: X - (X - p.x) * k, y: Y - (Y - p.y) * k, z }; }
/* snímek nesmí celý odjet z plátna: aspoň 60 bodů zůstane vidět */
function drz(s, p, W, H) { const [a, b] = obrys(s), pa = a * p.z / 2, pb = b * p.z / 2, m = 60; return { ...p, x: Math.min(W - m + pa, Math.max(m - pa, p.x)), y: Math.min(H - m + pb, Math.max(m - pb, p.y)) }; }
const rohy = r => [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]];
const mnohouhelnik = (s, p, r) => rohy(r).map(b => naPlatno(s, p, b[0], b[1]));
/* obdélník natažený na plátně → nejmenší obdélník na snímku, který ho obsahuje */
function zPlatna(s, p, X1, Y1, X2, Y2) { const b = [[X1, Y1], [X2, Y1], [X2, Y2], [X1, Y2]].map(q => naSnimek(s, p, q[0], q[1])), xs = b.map(q => q[0]), ys = b.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys); return omez([x, y, Math.max(...xs) - x, Math.max(...ys) - y], s.w, s.h); }
/* ukáže místo pole: vejde se celé a kolem zbude okolí */
function kMistu(s, r, W, H, zMax) { const a = uhel(s), c = Math.abs(Math.cos(a)), i = Math.abs(Math.sin(a)), w = r[2] * c + r[3] * i, h = r[2] * i + r[3] * c, z = Math.min(zMax || 3, W * 0.86 / w, H * 0.7 / h), p = { x: 0, y: 0, z }, b = naPlatno(s, p, r[0] + r[2] / 2, r[1] + r[3] / 2); return { x: W / 2 - b[0], y: H / 2 - b[1], z }; }
/* zmenšení na nejdelší stranu max; místa polí se přepočítají */
function zmensi(s, max) {
  const k = Math.min(1, max / Math.max(s.w, s.h)); if (k === 1) return s;
  const w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k));
  return { ...s, w, h, pole: s.pole.map(p => ({ ...p, r: p.r && omez(p.r.map(x => x * k), w, h) })) };
}

/* ---------- text ---------- */
const celyText = s => s.pole.map(p => p.text.trim()).filter(Boolean).join('\n');
/* přepis s názvy polí pro soubor, tisk a deník */
function prepis(s, bezHlavicky) {
  const v = bezHlavicky ? [] : [s.nazev, [s.zdroj, s.rok && 'rok ' + s.rok].filter(Boolean).join(', '), ''].filter((x, i) => x || i === 2);
  for (const p of s.pole) if (p.text.trim()) v.push((p.nazev ? p.nazev + ': ' : '') + p.text.trim());
  if (s.pozn.trim()) v.push('', 'Poznámka: ' + s.pozn.trim()); return v.join('\n').trim();
}
const vyplneno = s => s.pole.filter(p => p.text.trim()).length;
/* rubriky, které ještě chybí; prázdná pole beze jména se nahradí */
function sRubrikami(s, druh) { const ma = new Set(s.pole.map(p => p.nazev)), pole = s.pole.filter(p => p.nazev || p.text.trim() || p.r); return { ...s, druh, pole: pole.concat(RUBRIKY[druh].filter(n => !ma.has(n)).map(n => novePole(n))) }; }

/* ---------- soubor se snímkem ---------- */
const doSouboru = (s, data) => JSON.stringify({ ...s, obraz: data });
function zeSouboru(j) { const s = normalizuj(j); if (typeof j.obraz !== 'string' || !RE_OBRAZ.test(j.obraz.slice(0, 40))) throw new Error('V souboru chybí obrázek.'); return { snimek: s, obraz: j.obraz }; }
const RE_OBRAZ = /^data:(image\/(?:jpeg|png|webp|gif|avif|bmp));base64,/;
/* data URL → { typ, bajty }; po kusech, ať ani desítky megabajtů nenarazí na meze regulárních výrazů a adres */
function bajtyObrazu(url) {
  const m = RE_OBRAZ.exec(String(url).slice(0, 40)), zle = () => new Error('Obrázek v souboru je poškozený.'); if (!m) throw zle();
  const t = url.slice(m[0].length), n = t.length, vypln = t.endsWith('==') ? 2 : t.endsWith('=') ? 1 : 0; if (n % 4) throw zle();
  const v = new Uint8Array(n / 4 * 3 - vypln), KUS = 1 << 20; let o = 0;
  for (let i = 0; i < n; i += KUS) { let b; try { b = atob(t.slice(i, i + KUS)); } catch (e) { throw zle(); } for (let k = 0; k < b.length; k++) v[o++] = b.charCodeAt(k); }
  if (o !== v.length) throw zle(); return { typ: m[1], bajty: v };
}
/* chyba znamená plné úložiště? (Chrome, Firefox i Safari ji hlásí jinak) */
const jePlno = e => !!e && (/quota|NS_ERROR_(FILE_NO_DEVICE_SPACE|DOM_QUOTA)|full/i.test(`${e.name || ''} ${e.message || ''}`) || e.code === 22);
const velikost = b => (b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB');

const api = { VERZE, UPRAVY, RUBRIKY, novePole, novySnimek, normalizuj, omez, upraveno, uhel, naPlatno, naSnimek, obrys, celySnimek, zvetsi, drz, mnohouhelnik, zPlatna, kMistu, zmensi, celyText, prepis, vyplneno, sRubrikami, doSouboru, zeSouboru, bajtyObrazu, jePlno, velikost, id };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else koren.MATRIKY_STUL = api;
})(typeof window !== 'undefined' ? window : globalThis);
