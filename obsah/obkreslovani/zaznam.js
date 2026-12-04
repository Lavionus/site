/* Obkreslování kamerou – snímek kresby (sken papíru), porovnání s předlohou, časosběr a video.
   Stránka předá init({snimek, porovnani, zprava, priZmene}); snímky časosběru drží v paměti. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let K = null;                 // kontext ze stránky
  let posledni = null;          // posledni snímek {platno, sken, pxNaMm}
  const snimky = [];            // časosběr: {blob, w, h}
  let casovac = 0, zacatek = 0, bezi = false, ulozenoVideo = true, cekaNaKameru = false;
  let videoBlob = null;

  const cekej = ms => new Promise(r => setTimeout(r, ms));
  const naBlob = (c, typ, q) => new Promise(r => c.toBlob(r, typ, q));
  const dnes = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };
  const cas = ms => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return `${Math.floor(m / 60) ? Math.floor(m / 60) + ':' : ''}${String(m % 60).padStart(Math.floor(m / 60) ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`; };

  // ---------- snímek a porovnání ----------
  function prekresliSnimek() {
    if (!posledni) return;
    const c = $('snimekPlatno'), p = posledni.platno;
    c.width = p.width; c.height = p.height;
    const g = c.getContext('2d');
    g.drawImage(p, 0, 0);
    const por = posledni.sken && $('porovnat').checked && K.porovnani && K.porovnani(posledni.pxNaMm);
    if (por) {
      g.save();
      g.globalAlpha = +$('porovnaniPruhl').value / 100;
      g.setTransform(...OBKRESLOVANI.afinniNaRohy(por.platno.width, por.platno.height, por.rohy));
      g.drawImage(por.platno, 0, 0);
      g.restore();
    }
  }

  async function vyfot() {
    const p = await K.snimek(2400);
    if (!p) return;
    posledni = { platno: p, sken: !!p.sken, pxNaMm: p.pxNaMm || 0 };
    $('snimekTitulek').textContent = p.sken ? '📄 Sken papíru' : '📸 Snímek kamery';
    $('snimekInfo').textContent = p.sken
      ? `Papír srovnaný do roviny: ${p.width} × ${p.height} px (${(p.pxNaMm * 25.4).toFixed(0)} DPI).`
      : 'Bez kalibrace papíru je to obyčejný snímek kamery. Po 📐 kalibraci vznikne srovnaný sken a jde porovnat s předlohou.';
    $('porovnaniRadek').hidden = !p.sken;
    $('snimekSdilet').hidden = !(navigator.canShare && navigator.share);
    prekresliSnimek();
    const d = $('dlgSnimek'); if (!d.open) d.showModal();
  }

  async function ulozSnimek(sdilet) {
    const c = $('snimekPlatno');
    const blob = await naBlob(c, 'image/jpeg', 0.92);
    const nazev = `kresba_${dnes()}.jpg`;
    if (sdilet) {
      const f = new File([blob], nazev, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: 'Kresba' }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
    }
    ObkresProjekty.stahni(blob, nazev);
  }

  // ---------- časosběr ----------
  async function porid() {
    const p = await K.snimek(1280);
    if (!p) { if (!cekaNaKameru) { cekaNaKameru = true; K.zprava('⏺ Časosběr čeká na kameru'); } return; }
    cekaNaKameru = false;
    const blob = await naBlob(p, 'image/jpeg', 0.82);
    if (blob) { snimky.push({ blob, w: p.width, h: p.height }); ulozenoVideo = false; videoBlob = null; }   // staré video už nové snímky nemá
    K.priZmene();
  }
  function start(intervalS) {
    if (bezi) return;
    bezi = true; zacatek = Date.now();
    porid();
    casovac = setInterval(porid, Math.max(1, intervalS) * 1000);
    K.priZmene();
  }
  function stop() {
    if (!bezi) return;
    bezi = false; clearInterval(casovac);
    K.priZmene();
  }
  function zahodit() { stop(); snimky.length = 0; ulozenoVideo = true; videoBlob = null; K.priZmene(); }

  // ---------- video ----------
  function typVidea() {
    if (!window.MediaRecorder) return null;
    for (const t of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'])
      if (MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  function otevriVideo() {
    if (!snimky.length) { K.zprava('Časosběr zatím nemá žádné snímky.'); return; }
    stop();
    $('videoPostup').value = 0; $('videoUlozit').disabled = !videoBlob;
    const t = typVidea();
    $('videoInfo').textContent = t === null ? 'Tento prohlížeč neumí nahrávat video (MediaRecorder).'
      : `${snimky.length} snímků → při ${$('videoFps').value} snímcích/s video dlouhé ${(snimky.length / +$('videoFps').value).toFixed(1)} s.`;
    $('videoStart').disabled = t === null;
    const d = $('dlgVideo'); if (!d.open) d.showModal();
  }
  async function vytvorVideo() {
    const typ = typVidea(); if (typ === null) return;
    const fps = +$('videoFps').value;
    const w = Math.max(...snimky.map(s => s.w)), h = Math.max(...snimky.map(s => s.h));
    const c = document.createElement('canvas');
    c.width = w - w % 2; c.height = h - h % 2;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const proud = c.captureStream(fps);
    const rec = new MediaRecorder(proud, typ ? { mimeType: typ, videoBitsPerSecond: 6e6 } : undefined);
    const kusy = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) kusy.push(e.data); };
    const hotovo = new Promise(r => { rec.onstop = r; });
    $('videoStart').disabled = true; $('videoUlozit').disabled = true;
    rec.start(1000);
    const vsechny = snimky.concat(Array(Math.min(fps, 30)).fill(snimky[snimky.length - 1]));   // konec chvíli podržet
    for (let i = 0; i < vsechny.length; i++) {
      const bmp = await createImageBitmap(vsechny[i].blob);
      const s = Math.min(c.width / bmp.width, c.height / bmp.height);
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, (c.width - bmp.width * s) / 2, (c.height - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
      bmp.close && bmp.close();
      $('videoPostup').value = i / vsechny.length;
      await cekej(1000 / fps);
    }
    rec.stop(); await hotovo;
    proud.getTracks().forEach(t => t.stop());
    videoBlob = new Blob(kusy, { type: (typ || 'video/webm').split(';')[0] });
    $('videoPostup').value = 1;
    const vel = videoBlob.size >= 1048576 ? (videoBlob.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(videoBlob.size / 1024)) + ' kB';
    $('videoInfo').textContent = `Hotovo: ${vel}, ${(vsechny.length / fps).toFixed(1)} s.`;
    $('videoStart').disabled = false; $('videoUlozit').disabled = false;
  }
  function ulozVideo() {
    if (!videoBlob) return;
    ObkresProjekty.stahni(videoBlob, `casosber_${dnes()}.${videoBlob.type.includes('mp4') ? 'mp4' : 'webm'}`);
    ulozenoVideo = true;
  }

  function init(kontext) {
    K = kontext;
    $('porovnat').addEventListener('change', prekresliSnimek);
    $('porovnaniPruhl').addEventListener('input', () => { $('porovnat').checked = true; prekresliSnimek(); });
    $('snimekUlozit').onclick = () => ulozSnimek(false);
    $('snimekSdilet').onclick = () => ulozSnimek(true);
    $('snimekZavrit').onclick = () => $('dlgSnimek').close();
    $('videoStart').onclick = () => vytvorVideo().catch(e => { $('videoInfo').textContent = 'Video se nepodařilo vytvořit: ' + e.message; $('videoStart').disabled = false; });
    $('videoUlozit').onclick = ulozVideo;
    $('videoZavrit').onclick = () => $('dlgVideo').close();
    $('videoFps').onchange = () => otevriVideo();
    addEventListener('beforeunload', e => { if (snimky.length && !ulozenoVideo) { e.preventDefault(); e.returnValue = ''; } });
  }

  window.ObkresZaznam = {
    init, vyfot, start, stop, zahodit, otevriVideo,
    prepni: intervalS => (bezi ? stop() : start(intervalS)),
    stav: () => ({ bezi, pocet: snimky.length, delka: bezi ? Date.now() - zacatek : 0, text: cas(bezi ? Date.now() - zacatek : 0) })
  };
})();
