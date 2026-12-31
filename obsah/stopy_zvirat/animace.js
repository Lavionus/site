/* ============================================================
   stopy_zvirat/animace.js – ovládání pohyblivé stopní dráhy v atlasu (kdy a kde noha došlápne, počítá chuze.js)
   Bez klepnutí je dráha hotový obrázek jako dřív; animace běží jen po Přehrát a jen na viditelné stránce.
   ============================================================ */
(function () {
  'use strict';
  const { $, $$, esc, n2, jenZadni, PRIKAZY, tr } = window.STOPY, C = window.STOPY_CHUZE, K = window.STOPY_KRESBY;
  const BARVA = { LP: '#1f5fbf', PP: '#e07b00', LZ: '#1d8348', PZ: '#c0392b' }, ZKR = { LP: 'LP', PP: 'PP', LZ: 'LZ', PZ: 'PZ' };
  let A = null, raf = 0, cas = 0, rychlost = 1;
  const rozbor = p => {   // diagram došlapů: plný pruh = noha stojí na zemi
    const r = p.nohy.slice().sort((a, b) => 'LZLPPZPP'.indexOf(a) / 2 - 'LZLPPZPP'.indexOf(b) / 2), od = p.od, d = p.konec - od, X = t => 26 + 270 * (t - od) / d;
    return `<svg viewBox="0 0 300 ${r.length * 13 + 3}" class="dopady" role="img" aria-label="${esc(tr('Která noha kdy stojí na zemi'))}">${r.map((k, i) => `<text x="1" y="${i * 13 + 11}" font-size="9">${ZKR[k]}</text><path d="M26 ${i * 13 + 8}H296" class="osa"/>${p.dopady.filter(q => q.konc === k).map(q => `<rect x="${n2(X(q.od))}" y="${i * 13 + 3.5}" width="${n2(270 * (q.do - q.od) / d)}" height="9" rx="2" fill="${BARVA[k]}"/>`).join('')}`).join('')}<path class="ted" d="M0 0V${r.length * 13 + 3}"/></svg><p class="pozn"><span>${esc(C.REZIM[p.rezim])}</span> ${r.map(k => `<span class="noha"><i style="background:${BARVA[k]}"></i>${ZKR[k]} <span>${p.nohy.length === 2 ? (k[0] === 'L' ? 'levá' : 'pravá') : C.NOHY[k]}</span></span>`).join(' ')}</p><p class="pozn">Tempo, tělo a doba na zemi jsou jen schéma. Místo každé stopy odpovídá dráze.</p>`;
  };
  function vloz(d, typ, dr) {
    stop(); const p = C.plan(d, typ); A = { p, d, bezi: false, zap: false, H: dr.H };
    $('aAnim').innerHTML = `<div class="nadkresbou"><button class="tl" data-prikaz="animace" id="aHraj">▶ Přehrát</button><button class="tl" data-prikaz="animKrok">⏭ Další došlap</button><button class="tl" data-prikaz="animKonec" id="aKonec" hidden>Celá dráha</button><select id="aRychlost" aria-label="Rychlost" style="width:auto"><option value="1">rychlost 1×</option><option value="0.5">½×</option><option value="0.25">¼×</option></select></div>`;
    $('aRychlost').value = String(rychlost); $('aRychlost').onchange = e => { rychlost = +e.target.value; };
  }
  /** Vrstva s tělem a nohama nad otisky (stejné souřadnice jako dráha). */
  function priprav() {
    if (A.zap) return; A.zap = true; cas = A.p.od; const svg = $('aDraha').querySelector('svg'), p = A.p, d = A.d, v = K.svgVnitrek, w = Math.max(6, p.draha.W * 0.9, (d.kresba.z || d.kresba.p)[1] * 11), g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const L = p.panev == null ? w * 1.2 : p.trup;
    // schéma těla: trup mezi pánví a rameny, hlava vpředu, ocas vzadu (ptáci jen trup s hlavou)
    const x1 = p.panev == null ? -L * 0.55 : -L, telo = `<g id="aTelo" class="telo"><ellipse cx="${n2(x1 / 2)}" cy="0" rx="${n2(Math.max(w * 0.55, -x1 / 2 + w * 0.35))}" ry="${n2(w * 0.42)}"/><ellipse cx="${n2(w * 0.72)}" cy="0" rx="${n2(w * 0.42)}" ry="${n2(w * 0.24)}"/></g>`;
    g.innerHTML = telo + p.nohy.map(k => { const z = k[1] === 'Z' && jenZadni(d) ? 'z' : 'p'; return `<g data-noha="${k}"><circle r="${n2((d.kresba[z] || d.kresba.p)[0] * 6.4)}" fill="${BARVA[k]}"/><g class="chodidlo">${v(K.stopa(d, z, 'L', { pasparky: !!d.paspark }))}</g></g>`; }).join('');
    svg.appendChild(g); A.vrstva = g; A.stopy = $$('[data-stopa]', svg); $('aRozbor').innerHTML = rozbor(p); $('aKonec').hidden = false; ukaz();
  }
  function ukaz() {
    const p = A.p, s = C.stav(p, cas), dal = new Set(p.dopady.slice(0, s.hotove).map(q => String(q.i)));
    for (const g of A.stopy) g.style.visibility = dal.has(g.dataset.stopa) ? '' : 'hidden';
    for (const k of p.nohy) { const n = s.nohy[k], g = A.vrstva.querySelector(`[data-noha="${k}"]`), m = 1 + 0.12 * n.zdvih; g.setAttribute('transform', `translate(${n2(n.s)} ${n2(n.t)}) rotate(${n2(90 + n.uhel)}) scale(${n2(k[0] === 'P' ? -m : m)} ${n2(m)})`); g.firstChild.setAttribute('fill-opacity', n.zem ? 0.42 : 0.14); g.lastChild.style.opacity = n.zem ? 0 : 0.55; g.dataset.zem = n.zem ? '1' : '0'; }
    $('aTelo').setAttribute('transform', `translate(${n2(s.ramena)} 0)`);
    const t = $('aRozbor').querySelector('.ted'), x = 26 + 270 * (cas - p.od) / (p.konec - p.od); t.setAttribute('transform', `translate(${n2(Math.max(26, Math.min(296, x)))} 0)`);
    const o = $('aDraha'); if (o.scrollWidth > o.clientWidth + 4 && A.bezi) o.scrollLeft = (s.ramena - p.draha.s0) / (p.draha.s1 - p.draha.s0) * o.scrollWidth - o.clientWidth / 2;
  }
  function popisTl() { const b = $('aHraj'); if (b) b.textContent = A && A.bezi ? '⏸ Pozastavit' : '▶ Přehrát'; }
  function smycka(ted) {
    if (!A || !A.bezi) return; if (!$('aDraha') || !A.vrstva.isConnected || $('p-atlas').hidden) { stop(); return; }
    const dt = A.minule ? Math.min(0.1, (ted - A.minule) / 1000) : 0; A.minule = ted; cas += dt / A.p.chod.tempo * rychlost; if (cas > A.p.konec + 0.7) cas = A.p.od; ukaz(); raf = requestAnimationFrame(smycka);
  }
  function stop() { cancelAnimationFrame(raf); if (A) { A.bezi = false; A.minule = 0; } popisTl(); }
  function hraj() { priprav(); if (cas >= A.p.konec) cas = A.p.od; A.bezi = true; A.minule = 0; popisTl(); raf = requestAnimationFrame(smycka); }
  Object.assign(PRIKAZY, {
    animace: () => { if (A.bezi) stop(); else hraj(); },
    animKrok: () => { stop(); priprav(); const q = A.p.dopady.find(x => x.od > cas + 1e-6); cas = q ? q.od : A.p.od; ukaz(); },
    animKonec: () => { stop(); if (!A.zap) return; A.zap = false; A.vrstva.remove(); for (const g of A.stopy) g.style.visibility = ''; $('aRozbor').innerHTML = ''; $('aKonec').hidden = true; $('aHraj').focus(); },
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  document.addEventListener('stopy-pohled', e => { if (e.detail !== 'atlas') stop(); });
  window.STOPY.poDetailu = vloz; window.STOPY.animace = { stav: () => ({ cas, zap: !!(A && A.zap), bezi: !!(A && A.bezi), plan: A && A.p }), nastav: t => { priprav(); stop(); cas = t; ukaz(); } };
})();
