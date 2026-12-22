/* Optické hračky – ovládání nad papir2d/stranka.js: přehrávání smyčky, pohled do válcového zrcadla (sledování paprsků), snímky z videa. */
/* global PAPIR_STRANKA, PAPIR_OBRAZEK, OPTIKA, PAPIR, Dialog */
(function () {
  'use strict';
  const J = OPTIKA, $ = id => document.getElementById(id), je = (...d) => p => d.includes(p.druh), an = je('anamorfoza'), ta = je('taumatrop'), sm = p => !an(p) && !ta(p);
  const POCET = { fenakistiskop: 12, zoetrop: 12, knizka: 36 };
  let hraje = true, cas = 0;
  const S = PAPIR_STRANKA({
    typ: 'opticke_hracky', nazev: 'Optické hračky', ikona: '🎞️', klic: 'webapp_opticke_hracky', soubor: 'opticka_hracka', vychozi: J.VYCHOZI, rucniStart: true, zpozdeni: 120,
    meze: { snimku: [6, 120, true], prumer: [60, 285], sterbina: [12, 40], sirkaSterbiny: [2, 8], otvor: [1, 15], buben: [80, 300], vyskaPasu: [25, 80], listekS: [35, 140], listekV: [30, 100], hrbet: [10, 35], opakovat: [1, 10, true], zrcadlo: [15, 120], vyskaObrazu: [10, 120], sirkaObrazu: [30, 95], okoDalka: [120, 1200], okoVyska: [80, 1200], od: [0, 36000], delka: [0.3, 60] },
    popis: p => J.DRUHY[p.druh] + (sm(p) ? ` – ${p.zdroj === 'video' ? 'vlastní snímky' : J.SMYCKY[p.smycka]}` : ''),
    dlazdice: { p: 'druh', nazev: 'Hračka', moznosti: [['fenakistiskop', '🎡', 'Fenakistiskop', 'Kotouč se štěrbinami před zrcadlo'], ['zoetrop', '🥁', 'Zoetrop', 'Otáčivý buben se štěrbinami'], ['knizka', '📖', 'Listovací knížka'], ['anamorfoza', '🪞', 'Obraz do válce', 'Zkreslený obrázek, který srovná válcové zrcadlo'], ['taumatrop', '🪀', 'Taumatrop', 'Dva obrázky na provázku']], po: (q, h) => { if (POCET[h]) q.snimku = POCET[h]; if (h === 'anamorfoza') q.zdroj = 'smycka'; } },
    levy: { nazev: 'Obrázky', ikona: '🎞️', oddily: [
      { id: 'zdroj', nazev: 'Co se hýbe', kdyz: sm, pole: [{ p: 'zdroj', popis: 'Zdroj', typ: 'vyber', cele: true, moznosti: [['smycka', 'kreslená smyčka'], ['video', 'vlastní video nebo obrázky']] }, { p: 'smycka', popis: 'Smyčka', typ: 'vyber', cele: true, kdyz: p => p.zdroj === 'smycka', moznosti: Object.entries(J.SMYCKY) }, { p: 'snimku', popis: 'Snímků', jedn: '' }, { p: 'opakovat', popis: 'Opakovat smyčku', jedn: '×', kdyz: p => p.druh === 'knizka' && p.zdroj === 'smycka' }, { p: 'pozpatku', popis: 'Pozpátku', typ: 'zaskrt', kdyz: p => p.zdroj === 'smycka' }] },
      { id: 'video', nazev: 'Vlastní snímky', kdyz: p => sm(p) && p.zdroj === 'video', pole: [{ p: 'od', popis: 'Od času', jedn: 's', krok: 0.1 }, { p: 'delka', popis: 'Délka úseku', jedn: 's', krok: 0.1 }], html: '<div class="tlacitka"><button type="button" class="tl" id="btnVideo">🎬 Vybrat video…</button><button type="button" class="tl" id="btnSnimky">🖼 Vybrat obrázky…</button></div><p class="napoveda" id="stavVidea">Zatím nic nevybráno. Video zůstává v tomto počítači a po zavření stránky ho vyberte znovu.</p>' },
      { id: 'taum', nazev: 'Dvojice obrázků', kdyz: ta, pole: [{ p: 'taumatrop', popis: 'Obrázky', typ: 'vyber', cele: true, moznosti: Object.entries(J.TAUM) }] },
      { id: 'obraz', nazev: 'Obrázek do zrcadla', kdyz: an, pole: [{ p: 'smycka', popis: 'Kresba', typ: 'vyber', cele: true, moznosti: Object.entries(J.SMYCKY) }], html: '<div class="tlacitka"><button type="button" class="tl" id="btnObr">🖼 Vlastní obrázek…</button><button type="button" class="tl" id="btnObrPryc">✕ Zpět na kresbu</button></div>' }] },
    pravy: { nazev: 'Rozměry', ikona: '📐', oddily: [
      { id: 'kotouc', nazev: 'Kotouč', kdyz: je('fenakistiskop', 'taumatrop'), pole: [{ p: 'prumer', popis: 'Průměr', krok: 5 }, { p: 'sterbina', popis: 'Délka štěrbiny', kdyz: je('fenakistiskop') }, { p: 'sirkaSterbiny', popis: 'Šířka štěrbiny', krok: 0.5, kdyz: je('fenakistiskop'), title: 'Užší = ostřejší, ale tmavší obraz' }, { p: 'otvor', popis: 'Otvor uprostřed', krok: 0.5, kdyz: je('fenakistiskop') }] },
      { id: 'buben', nazev: 'Buben', kdyz: je('zoetrop'), pole: [{ p: 'buben', popis: 'Průměr', krok: 5 }, { p: 'vyskaPasu', popis: 'Výška pásu' }, { p: 'sirkaSterbiny', popis: 'Šířka štěrbiny', krok: 0.5 }, { p: 'tmavy', popis: 'Potisknout plášť tmavě', typ: 'zaskrt', title: 'Tmavý plášť méně ruší; stačí i tmavý papír' }] },
      { id: 'listek', nazev: 'Lístek', kdyz: je('knizka'), pole: [{ p: 'listekS', popis: 'Šířka obrázku' }, { p: 'listekV', popis: 'Výška' }, { p: 'hrbet', popis: 'Okraj na sešití' }, { p: 'obalka', popis: 'Obálka', typ: 'zaskrt' }, { p: 'titul', popis: 'Nápis na obálce', typ: 'text', cele: true, max: 24, kdyz: p => p.obalka }] },
      { id: 'valec', nazev: 'Zrcadlo a oko', kdyz: an, pole: [{ p: 'zrcadlo', popis: 'Průměr válce', title: 'Trubka polepená zrcadlovou fólií, leštěná trubka nebo sklenice s fólií uvnitř' }, { p: 'vyskaObrazu', popis: 'Výška obrazu', krok: 5 }, { p: 'sirkaObrazu', popis: 'Šířka obrazu', jedn: '%', krok: 5, title: 'Část průměru válce' }, { p: 'okoDalka', popis: 'Oko od válce', krok: 10 }, { p: 'okoVyska', popis: 'Oko nad stolem', krok: 10 }] },
      { id: 'papir', nazev: 'Papír', souhrn: p => p.format, pole: [{ p: 'format', popis: 'Formát', typ: 'vyber', moznosti: [['A4', 'A4'], ['A3', 'A3'], ['Letter', 'Letter']] }] }] },
    predvolby: [
      { nazev: 'Běžící panáček', popis: 'fenakistiskop, 12 snímků', z: { druh: 'fenakistiskop', smycka: 'bezec', snimku: 12 } }, { nazev: 'Cválající kůň', popis: 'zoetrop, buben 18 cm', z: { druh: 'zoetrop', smycka: 'kun', snimku: 12, buben: 180 } },
      { nazev: 'Rostoucí kytka', popis: 'listovací knížka, 40 lístků', z: { druh: 'knizka', smycka: 'kytka', snimku: 40, opakovat: 1, titul: 'Kytka' } }, { nazev: 'Zoetrop z plechovky', popis: 'průměr 100 mm, 10 snímků', z: { druh: 'zoetrop', smycka: 'mic', snimku: 10, buben: 100, vyskaPasu: 30, sirkaSterbiny: 3 } },
      { nazev: 'Srdce do válce', popis: 'zrcadlo Ø 45 mm', z: { druh: 'anamorfoza', smycka: 'srdce' } }, { nazev: 'Pták v kleci', popis: 'taumatrop', z: { druh: 'taumatrop', taumatrop: 'klec' } }].map(v => Object.assign(v, { z: Object.assign({ zdroj: 'smycka' }, v.z) })),
    sestav: (p, x) => J.sestav(p, x),
    pohledy: [{ id: 'ukazka', nazev: 'Jak to vypadá', kresli: (el, p, r) => ukazka(el, p, r) }],
    tlacitka: [{ id: 'btnHraj', text: '⏸', title: 'Zastavit nebo spustit pohyb', f: b => { hraje = !hraje; b.textContent = hraje ? '⏸' : '▶'; } }],
    napoveda: `<p><b>Fenakistiskop</b> je kotouč z roku 1832: postavte se s ním před zrcadlo, roztočte ho a štěrbinami sledujte odraz. <b>Zoetrop</b> je otáčivý buben, do kterého se díváte štěrbinami shora z boku – vidí ho víc lidí najednou.</p>
      <p><b>Listovací knížka:</b> lístky vystřihněte, srovnejte podle čísel, okraj sešijte sponkami nebo sevřete klipem a listujte palcem. Papír 160–200 g listuje lépe než kancelářský.</p>
      <p><b>Vlastní video:</b> vyberte krátký záběr s jasným pohybem na klidném pozadí, nastavte začátek a délku úseku. Místo videa jde vybrat i několik obrázků – seřadí se podle jména.</p>
      <p><b>Obraz do válce:</b> doprostřed listu postavte lesklý válec uvedeného průměru a dívejte se od spodního okraje z nastavené výšky. Vysoký lesk má chromovaná trubka nebo zrcadlová fólie na trubce.</p>`,
  });
  window.S_OPTIKA = S;

  /* ---------- ukázka: přehrávání / zrcadlo ---------- */
  function ukazka(el, p, r) {
    if (an(p)) { zrcadlo(el, p, r); return; }
    if (!el.querySelector('svg')) el.innerHTML = '<svg viewBox="-6 -6 112 112" style="position:absolute;inset:52px 0 8px;width:100%;height:calc(100% - 60px)"></svg>';
    const s = el.querySelector('svg'); let v;
    if (ta(p)) { const a = r.archy[0]; if (!a) return; const V = a.prvky.filter(q => q.v === 'tisk' && q.c), R = Math.min(p.prumer, a.w - 20, a.h / 2 - 14) / 2, pul = 2 * R + 14, ob = (strana, k) => PAPIR.vnitrekSvg({ prvky: V.filter(q => { const y = q.c[0][2]; return strana ? y > pul : y <= pul; }).map(q => Object.assign({}, q, { c: PAPIR.mapuj(q.c, (x, y) => (strana ? [50 - (x - a.w / 2) * 50 / R, 50 - (y - 3 * R - 18) * 50 / R] : [50 + (x - a.w / 2) * 50 / R, 50 + (y - R - 10) * 50 / R])), sila: q.sila * 50 / R, kryti: k })) }); const f = hraje ? Math.floor(cas * 8) % 2 : -1; v = '<circle cx="50" cy="50" r="50" fill="#fff"/>' + (f < 0 ? ob(0, 0.85) + ob(1, 0.85) : ob(0, f ? 0.35 : 1) + ob(1, f ? 1 : 0.35)); } else { const n = r.n || p.snimku, cyk = p.druh === 'knizka' ? 15 : 12, i = Math.floor(cas * cyk) % n; v = '<rect x="-3" y="-3" width="106" height="106" rx="3" fill="#fff"/>' + PAPIR.vnitrekSvg({ prvky: J.snimek(p, S, i, p.druh === 'knizka' && p.zdroj === 'smycka' ? Math.max(4, Math.round(n / p.opakovat)) : n, 50, 50, 96) }); }
    s.innerHTML = v;
  }
  /** Pohled z nastaveného oka: paprsek → válec → odraz → papír (nezávislé ověření zkreslení). */
  async function zrcadlo(el, p, r) {
    const a = r.archy[0]; if (!a || !r.stred) return; let c = el.querySelector('canvas');
    if (!c) { el.innerHTML = '<canvas style="max-width:100%;max-height:calc(100% - 60px);position:absolute;inset:52px 0 8px;margin:auto"></canvas>'; c = el.querySelector('canvas'); } if (c.r === r) return;
    const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PAPIR.svg(a, { papir: '#ffffff' })); await i.decode(); if (S.r !== r) return; const k = 4, t = document.createElement('canvas'); t.width = Math.round(a.w * k); t.height = Math.round(a.h * k); const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, t.width, t.height); const T = g.getImageData(0, 0, t.width, t.height).data;
    const [cx, cy] = r.stred, R = p.zrcadlo / 2, vv = Math.max(r.vyskaValce, p.vyskaObrazu + 12), W = 640, H = 520, E = [0, p.okoDalka, p.okoVyska], C = [0, 12, vv * 0.32], f = [C[0] - E[0], C[1] - E[1], C[2] - E[2]], L = Math.hypot(...f), F = f.map(x => x / L), U = [0, F[2], -F[1]].map(x => x * (-F[1] > 0 ? 1 : -1)), z = Math.max(a.w * 0.62, vv * 1.5) / L / W;
    c.width = W; c.height = H; const ctx = c.getContext('2d'), I = ctx.createImageData(W, H), D = I.data;
    const papir = (x, y) => { const X = Math.floor((x + cx) * k), Y = Math.floor((y + cy) * k); if (X < 0 || Y < 0 || X >= t.width || Y >= t.height) return null; const o = (Y * t.width + X) * 4; return [T[o], T[o + 1], T[o + 2]]; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x - W / 2) * z, v = (H / 2 - y) * z, d = [F[0] + u, F[1] + U[1] * v, F[2] + U[2] * v]; let b = null; const A = d[0] * d[0] + d[1] * d[1], B = E[1] * d[1], Q = B * B - A * (E[1] * E[1] - R * R);
      if (Q > 0) { const s = (-B - Math.sqrt(Q)) / A, h = [d[0] * s, E[1] + d[1] * s, E[2] + d[2] * s]; if (h[2] > 0 && h[2] < vv) { const q = 2 * (d[0] * h[0] + d[1] * h[1]) / (R * R), rr = [d[0] - q * h[0], d[1] - q * h[1], d[2]]; if (rr[2] < 0) b = papir(h[0] - rr[0] * h[2] / rr[2], h[1] - rr[1] * h[2] / rr[2]); b = b ? b.map(w => w * 0.94) : [150, 160, 172]; } }
      if (!b && d[2] < 0) { const s = -E[2] / d[2], X = d[0] * s, Y = E[1] + d[1] * s; b = papir(X, Y); if (Q > 0 && E[2] + d[2] * (-B - Math.sqrt(Q)) / A > vv && Math.hypot(d[0] * (vv - E[2]) / d[2], E[1] + d[1] * (vv - E[2]) / d[2]) < R) b = [95, 104, 116]; b = b || [181, 150, 118]; }
      const o = (y * W + x) * 4; b = b || [226, 231, 238]; D[o] = b[0]; D[o + 1] = b[1]; D[o + 2] = b[2]; D[o + 3] = 255;
    }
    ctx.putImageData(I, 0, 0); c.r = r;
  }
  let pred = 0; (function smycka(t) { requestAnimationFrame(smycka); const d = Math.min(0.2, (t - pred) / 1000 || 0); pred = t; if (!hraje || document.hidden || !S.r || an(S.app.p)) return; const a = Math.floor(cas * 15), b = Math.floor((cas += d) * 15); if (a !== b && !$('pohled_ukazka').hidden) S.kresli(); })(0);

  /* ---------- zkreslení vlastního obrázku: síť trojúhelníků obraz → papír ---------- */
  let zkr = { k: '' };
  S.zkresli = (p, W, H, cx, cy) => {
    const kl = JSON.stringify([p.zrcadlo, p.vyskaObrazu, p.sirkaObrazu, p.okoDalka, p.okoVyska, W, H, cx, cy, S.obrVerze]); if (zkr.k === kl) return zkr.d;
    const k = 6, w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), I = g.createImageData(w, h), D = I.data, o = S.obr, sw = o.width, sh = o.height, Z = o.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data, N = 90;
    const pom = Math.min(1, (sw / sh) / (p.zrcadlo * p.sirkaObrazu / 100 / p.vyskaObrazu)), pv = Math.min(1, (p.zrcadlo * p.sirkaObrazu / 100 / p.vyskaObrazu) / (sw / sh)); D.fill(255);
    const B = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const b = J.odraz(p, (i / N * 2 - 1) * pom, j / N * pv); B.push(b && [(b[0] + cx) * k, (b[1] + cy) * k, i / N * (sw - 1), (1 - j / N) * (sh - 1)]); }
    const troj = (a, b, d) => { if (!a || !b || !d) return; const q = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]); if (!q) return; for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], d[1]))); y <= Math.min(h - 1, Math.max(a[1], b[1], d[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], d[0]))); x <= Math.min(w - 1, Math.max(a[0], b[0], d[0])); x++) { const m = ((x - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / q, n = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / q; if (m < -1e-6 || n < -1e-6 || m + n > 1.000001) continue; const s = (Math.round(a[3] + m * (b[3] - a[3]) + n * (d[3] - a[3])) * sw + Math.round(a[2] + m * (b[2] - a[2]) + n * (d[2] - a[2]))) * 4, t = (y * w + x) * 4; D[t] = Z[s]; D[t + 1] = Z[s + 1]; D[t + 2] = Z[s + 2]; } };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; troj(B[a], B[a + 1], B[a + N + 2]); troj(B[a], B[a + N + 2], B[a + N + 1]); }
    g.putImageData(I, 0, 0); zkr = { k: kl, d: c.toDataURL('image/jpeg', 0.9) }; return zkr.d;
  };
  S.obrVerze = 0; const O = PAPIR_OBRAZEK({ klic: 'opticke_hracky', max: 1200, zmena: c => { if (c) { const b = document.createElement('canvas'); b.width = c.width; b.height = c.height; const g = b.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, b.width, b.height); g.drawImage(c, 0, 0); S.obr = b; } else S.obr = null; S.obrVerze++; if (S.r) S.prepocitej(); } });
  $('btnObr').addEventListener('click', O.otevri); $('btnObrPryc').addEventListener('click', O.smaz);

  /* ---------- snímky z videa nebo z obrázků ---------- */
  const vstup = (prijme, vic, f) => { const v = document.createElement('input'); v.type = 'file'; v.accept = prijme; v.multiple = vic; v.className = 'skryty'; document.body.appendChild(v); v.addEventListener('change', () => { const s = [...v.files]; v.value = ''; if (s.length) f(s); }); return v; };
  const stav = t => { $('stavVidea').textContent = t; };
  const zmensi = (z, w, h) => { const k = Math.min(1, 480 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(z, 0, 0, c.width, c.height); return { data: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height }; };
  let video = null, poradi = 0;
  const udalost = (e, j, ms = 8000) => new Promise((ok, ne) => { const t = setTimeout(() => ne(new Error('video neodpovídá')), ms); e.addEventListener(j, () => { clearTimeout(t); ok(); }, { once: true }); e.addEventListener('error', () => { clearTimeout(t); ne(new Error('video nejde přehrát')); }, { once: true }); });
  async function vyber() {
    if (!video) return; const moje = ++poradi, p = S.app.p, n = p.snimku, V = []; const D = Number.isFinite(video.duration) ? video.duration : p.od + p.delka, od = Math.min(p.od, Math.max(0, D - 0.1)), dl = Math.min(p.delka, D - od);
    try { for (let i = 0; i < n; i++) { const t = od + dl * i / n; if (Math.abs(video.currentTime - t) > 1e-4) { const c = udalost(video, 'seeked'); video.currentTime = t; await c; } if (moje !== poradi) return; V.push(zmensi(video, video.videoWidth, video.videoHeight)); stav(`Vybírám snímky: ${i + 1} z ${n}`); } S.snimky = V; stav(`Snímků z videa: ${n}, úsek ${od.toFixed(1).replace('.', ',')}–${(od + dl).toFixed(1).replace('.', ',')} s`); S.prepocitej(); } catch (e) { stav('Snímky se nepodařilo vybrat.'); Dialog.chyba('Z videa se nepodařilo vybrat snímky. Zkuste MP4 (H.264) nebo WebM.'); }
  }
  S.nactiVideo = async f => { if (video) URL.revokeObjectURL(video.src); video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto'; const c = udalost(video, 'loadeddata', 15000); video.src = URL.createObjectURL(f); try { await c; } catch (e) { video = null; Dialog.chyba('Tohle video prohlížeč neumí otevřít. Zkuste MP4 (H.264) nebo WebM.'); return; } if (S.app.p.zdroj !== 'video') { S.app.zmen(q => { q.zdroj = 'video'; }); S.app.naplnFormular(); } klicV = klic(); await vyber(); };
  const vv = vstup('video/*', false, s => S.nactiVideo(s[0])), vo = vstup('image/*', true, async s => { video = null; poradi++; const V = []; for (const f of s.sort((a, b) => a.name.localeCompare(b.name, 'cs', { numeric: true })).slice(0, 120)) { const u = URL.createObjectURL(f), i = new Image(); try { i.src = u; await i.decode(); V.push(zmensi(i, i.naturalWidth, i.naturalHeight)); } catch (e) { /* vadný obrázek se vynechá */ } finally { URL.revokeObjectURL(u); } } if (!V.length) { Dialog.chyba('Žádný z vybraných souborů nejde otevřít jako obrázek.'); return; } S.snimky = V; stav(`Vlastních obrázků: ${V.length}`); S.prepocitej(); });
  $('btnVideo').addEventListener('click', () => vv.click()); $('btnSnimky').addEventListener('click', () => vo.click());
  const klic = () => { const p = S.app.p; return [p.snimku, p.od, p.delka].join(); }; let klicV = '', cek = 0;
  setInterval(() => { if (!video || S.app.p.zdroj !== 'video' || klic() === klicV) return; klicV = klic(); clearTimeout(cek); cek = setTimeout(vyber, 300); }, 300);
  S.start(); O.obnov();
})();
