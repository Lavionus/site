/* ============================================================
   mramorovani/video.js – vznik papíru jako video. Snímky se počítají z času podle film.js, ne nahráváním obrazovky,
   takže nezáleží na rychlosti počítače a poslední snímek je přesně hotový papír.
   Kodéry po řadě: WebCodecs H.264 → MP4, WebCodecs VP9/VP8/AV1 → WebM (Firefox), MediaRecorder → WebM z předem hotových snímků.
   Hotový soubor se před uložením přehraje a změří.
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, F = window.MRAMOR_FILM, { $, T, cis } = U, TVARY = { arch: null, ctverec: [1080, 1080], vysku: [1080, 1920], sirku: [1920, 1080] }, FPS = 30;
  let vysledek = null, url = '';
  const sude = x => Math.max(2, 2 * Math.round(x / 2));

  function rozmery(p, tvar, vyska) {              // plátno videa a umístění archu v něm
    const t = TVARY[tvar], tit = $('viTitulky').checked; let W, H; if (t) { const k = vyska / 1080; W = sude(t[0] * k); H = sude(t[1] * k); } else { const m = vyska / Math.max(1, Math.min(p.sirka, p.vyska)); W = p.sirka * m; H = p.vyska * m; const o = Math.min(1, 1920 * vyska / 1080 / Math.max(W, H)); W = sude(W * o); H = sude(H * o); }
    const pruh = tit ? Math.round(Math.min(W, H) * 0.13) : 0, okr = t ? Math.round(Math.min(W, H) * 0.03) : 0; if (!t && pruh) H = sude(H + pruh); const mw = W - 2 * okr, mh = H - pruh - 2 * okr, mm = Math.max(p.sirka / mw, p.vyska / mh), w = Math.min(mw, Math.round(p.sirka / mm)), h = Math.min(mh, Math.round(p.vyska / mm));
    return { W, H, pruh, x: Math.round((W - w) / 2), y: okr + Math.round((mh - h) / 2), r: { w, h, mm, ss: 2 } };
  }
  function casy(plan, sekund) {                   // rozvrh: začátek, úseky s krátkou pauzou, konec s hotovým papírem
    const N = Math.round(sekund * FPS), zac = Math.round(0.4 * FPS), kon = Math.min(Math.round(2 * FPS), Math.round(N * 0.15)), vaha = plan.map(u => u.delka + 350), soucet = vaha.reduce((a, b) => a + b, 0), prac = N - zac - kon; let s = 0;
    const useky = plan.map((u, i) => { const a = zac + Math.round(prac * s / soucet); s += vaha[i]; const b = zac + Math.round(prac * s / soucet); return { u, a, b, kresli: Math.max(1, Math.round((b - a) * u.delka / vaha[i])) }; }); return { N, zac, useky };
  }
  function titulek(x, z, u, i, n) {
    x.fillStyle = '#17181b'; x.fillRect(0, z.H - z.pruh, z.W, z.pruh); if (!u) return; const a = Math.round(z.pruh * 0.2), b = Math.round(z.pruh * 0.27); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#b9bcc4'; x.font = `${a}px system-ui, sans-serif`; x.fillText(`${T('krok {a} z {b}', { a: i + 1, b: n })} · ${T(u.nazev)}`, z.W / 2, z.H - z.pruh * 0.8, z.W * 0.94);
    x.fillStyle = '#fff'; let vel = b, r; const slova = T(u.text).split(' '); do { x.font = `${vel}px system-ui, sans-serif`; r = ['']; for (const s of slova) { const t = r[r.length - 1] + (r[r.length - 1] ? ' ' : '') + s; if (x.measureText(t).width > z.W * 0.94 && r[r.length - 1]) r.push(s); else r[r.length - 1] = t; } vel *= 0.92; } while (r.length > 2 && vel > a * 0.7); r.slice(0, 3).forEach((t, j) => x.fillText(t, z.W / 2, z.H - z.pruh * 0.38 + (j - (Math.min(3, r.length) - 1) / 2) * vel * 1.3, z.W * 0.94));
  }

  /* projde film snímek po snímku; dej(číslo) se čeká; vrací false při zrušení */
  async function film(p, z, sekund, c, dej, riz, zprava) {
    const x = c.getContext('2d'), plan = F.plan(p), R = casy(plan, sekund), n = plan.length; let k = 0; const pozadi = p.papir.barva;
    const kresli = (obr, u, i, pres, a) => { x.globalAlpha = 1; x.fillStyle = z.r.w >= z.W - 1 ? pozadi : '#26282d'; x.fillRect(0, 0, z.W, z.H); x.drawImage(obr, z.x, z.y); if (pres) { x.globalAlpha = a; x.drawImage(pres, z.x, z.y); x.globalAlpha = 1; } if (z.pruh) titulek(x, z, u, i, n); };
    const vloz = async () => { await dej(k); k++; zprava(k / R.N); }; let pred = await F.obraz(p, plan.length ? plan[0].od : 0, z.r, 'bezMasky', riz); if (!pred || riz.konec()) return false;
    while (k < R.zac) { kresli(pred, plan[0], 0); await vloz(); }
    for (let i = 0; i < R.useky.length; i++) {
      const { u, b, kresli: m } = R.useky[i], s = await F.usek(p, u, pred, z.r, riz); if (!s || riz.konec()) return false; const od = k, pro = Math.min(6, Math.max(1, b - od - m)); let c1 = pred;
      while (k < b) { if (riz.konec()) return false; const j = k - od + 1; if (j <= m) { c1 = await s.snimek(j / m); kresli(c1, u, i); } else kresli(c1, u, i, s.po, Math.min(1, (j - m) / pro)); await vloz(); }
      s.konec(); pred = s.po;
    }
    const konec = await F.obraz(p, p.kroky.length, z.r, undefined, riz); if (!konec || riz.konec()) return false; while (k < R.N) { kresli(konec); await vloz(); } return true;
  }

  async function knihovna() { if (!window.Mediabunny) await U.skript('lib/mediabunny.min.js'); return window.Mediabunny; }
  async function vyrob(p, z, sekund, riz, zprava) {
    const c = U.platno(z.W, z.H); let MB = null, kodek = null, mp4 = true; const roz = { width: z.W, height: z.H };
    if (!window.MRAMOR_BEZ_KODERU && typeof VideoEncoder !== 'undefined') try { MB = await knihovna(); kodek = await MB.getFirstEncodableVideoCodec(['avc'], roz); if (!kodek) { mp4 = false; kodek = await MB.getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], roz); } } catch (e) { console.warn(e); kodek = null; }
    if (kodek) {
      const v = new MB.Output({ format: mp4 ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), s = new MB.CanvasSource(c, { codec: kodek, bitrate: MB.QUALITY_HIGH, keyFrameInterval: 2 }); v.addVideoTrack(s, { frameRate: FPS }); await v.start();
      try { if (!await film(p, z, sekund, c, k => s.add(k / FPS, 1 / FPS), riz, zprava)) { await v.cancel(); return null; } await v.finalize(); } catch (e) { try { await v.cancel(); } catch (x) { /* už zrušené */ } throw e; }
      return { blob: new Blob([v.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), typ: mp4 ? 'mp4' : 'webm', kodek };
    }
    return nahraj(p, z, sekund, c, riz, zprava);
  }
  /* bez WebCodecs: snímky se napřed spočítají a uloží jako JPEG, pak se ve správném tempu nahrají */
  async function nahraj(p, z, sekund, c, riz, zprava) {
    const typ = window.MediaRecorder && c.captureStream ? ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) : null; if (!typ) throw new Error(T('Tento prohlížeč neumí ukládat video.'));
    const s = []; if (!await film(p, z, sekund, c, async () => { s.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92))); }, riz, f => zprava(0.7 * f))) return null;
    const x = c.getContext('2d'), kusy = [], rec = new MediaRecorder(c.captureStream(FPS), { mimeType: typ, videoBitsPerSecond: 14e6 }), hot = new Promise((ok, zle) => { rec.onstop = ok; rec.onerror = e => zle(e.error || new Error('MediaRecorder')); }); rec.ondataavailable = e => { if (e.data.size) kusy.push(e.data); };
    const prvni = await createImageBitmap(s[0]); x.drawImage(prvni, 0, 0); rec.start(500); const t0 = performance.now(); let posl = 0;
    for (;;) { const t = (performance.now() - t0) / 1000; if (riz.konec()) { rec.stop(); await hot; return null; } if (t >= sekund) break; const k = Math.min(s.length - 1, Math.floor(t * FPS)); if (k !== posl) { posl = k; const b = await createImageBitmap(s[k]); x.drawImage(b, 0, 0); b.close(); } zprava(0.7 + 0.3 * t / sekund); await new Promise(r => setTimeout(r, 8)); }
    rec.stop(); await hot; let blob = new Blob(kusy, { type: typ.split(';')[0] });
    try { const MB = await knihovna(), vst = new MB.Input({ source: new MB.BlobSource(blob), formats: MB.ALL_FORMATS }), v = new MB.Output({ format: blob.type === 'video/mp4' ? new MB.Mp4OutputFormat() : new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), pr = await MB.Conversion.init({ input: vst, output: v }); await pr.execute(); blob = new Blob([v.target.buffer], { type: blob.type }); } catch (e) { console.warn('délka se do souboru nedoplnila', e); }     // nahrávka nemá v hlavičce délku
    return { blob, typ: blob.type === 'video/mp4' ? 'mp4' : 'webm', kodek: 'MediaRecorder' };
  }
  /* otevře hotový soubor v přehrávači: jde přehrát a jak je dlouhý */
  function over(v, adresa) { return new Promise((ok, zle) => { const cas = setTimeout(() => zle(new Error(T('Video se nepodařilo přehrát.'))), 20000), hotovo = () => { clearTimeout(cas); v.onloadeddata = v.onerror = v.ondurationchange = null; ok({ delka: v.duration, w: v.videoWidth, h: v.videoHeight }); }; v.onerror = () => { clearTimeout(cas); zle(new Error(T('Video se nepodařilo přehrát.'))); }; v.onloadeddata = () => { if (Number.isFinite(v.duration)) return hotovo(); v.ondurationchange = () => { if (Number.isFinite(v.duration)) { v.currentTime = 0; hotovo(); } }; v.currentTime = 1e7; }; v.src = adresa; v.load(); }); }

  function zahod() { const v = $('viPrehled'); v.pause(); v.removeAttribute('src'); v.load(); if (url) URL.revokeObjectURL(url); url = ''; vysledek = null; $('viHotovo').hidden = true; }
  const sekund = () => { const v = $('viDelka').value; return v === 'auto' ? Math.max(8, Math.min(90, Math.round(F.plan(U.p).reduce((a, u) => a + u.delka + 350, 2400) / 1000))) : +v; };
  U.info_vi = () => { const z = rozmery(U.p, $('viTvar').value, +$('viVyska').value); $('viInfo').textContent = T('{w} × {h} bodů, {s} s, kroků: {n}.', { w: z.W, h: z.H, s: sekund(), n: F.plan(U.p).length }); };
  U.video = () => { if (!F.plan(U.p).length) return Dialog.info(T('Papír nemá žádné kroky.')); U.stop(); if (U.kur !== null) { U.kur = null; U.obnov(); U.prekresli(); } zahod(); U.otevri('dVideo'); U.info_vi(); };
  for (const i of ['viTvar', 'viDelka', 'viVyska', 'viTitulky']) $(i).onchange = () => { zahod(); U.info_vi(); };
  $('viVytvor').onclick = () => { zahod(); return U.prace('vi', ['viVytvor', 'viTvar', 'viDelka', 'viVyska', 'viTitulky'], async (pr, riz) => {
    const p = JSON.parse(JSON.stringify(U.p)), s = sekund(), z = rozmery(p, $('viTvar').value, +$('viVyska').value), t0 = performance.now(), r = await vyrob(p, z, s, riz, f => pr(f, performance.now() - t0)); if (!r) return null;
    url = URL.createObjectURL(r.blob); const m = await over($('viPrehled'), url); if (Math.abs(m.delka - s) > Math.max(0.5, s * 0.05)) console.warn('délka videa', m.delka, 'místo', s); vysledek = Object.assign(r, m, { chtel: s, ms: performance.now() - t0 });
    $('viHotovo').hidden = false; $('viUdaje').textContent = T('Hotovo: {s} s, {w} × {h}, {mb} MB, {typ}.', { s: cis(m.delka), w: m.w, h: m.h, mb: cis(r.blob.size / 1e6), typ: r.typ === 'mp4' ? 'MP4' : 'WebM' }); return r;
  }); };
  $('viUloz').onclick = () => { if (vysledek) U.stahni(vysledek.blob, U.jmeno(vysledek.typ, 'vznik')); };
  $('dVideo').addEventListener('close', () => { if (!$('viZrus').hidden) $('viZrus').click(); zahod(); });
  U._video = { rozmery, casy, get vysledek() { return vysledek; } };
})();
