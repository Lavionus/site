/* ============================================================
   Vrána v pasti – vykreslení, ovládání a obrazovky (prohlížeč).
   Logické plátno 320 × 200: obrazovka světa 320 × 176 + pruh 24 px.
   Grafika je zatím kreslená kódem (E1); skutečné sprity přijdou v E5.
   ============================================================ */
(function (V) {
  'use strict';
  const T = V.T, SW = V.SL * T, SH = V.RA * T, HUD = 24, W = SW, H = SH + HUD;

  const cv = document.getElementById('cv');
  const g = cv.getContext('2d');
  // logické souřadnice 320 × 200; plátno má K× víc pixelů (K podle velikosti okna a DPI, 2–6)
  let K = 4;
  cv.width = W * K; cv.height = H * K;

  let st = null, faze = 'titul', pauza = false, svetIdx = 0;
  let pozadi = null, pozadiKlic = null, pozadiVerze = -1, zablesk = 0, otres = 0, hlaska = null, svetlo = 0;
  const castice = [];
  const vstup = { vlevo: false, vpravo: false, nahoru: false, dolu: false, skok: false, strelba: false, dynamit: false, hul: false };

  // ---------- pomocné ----------
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const PRICINY = { bodaky: 'Bodáky. Příště skoč.', vybuch: 'Dynamit. Utéct se dalo.', pad: 'Pád do mraků. Dole už nic nebylo.', restart: '' };
  const HUDBA_SVETA = { sluj: 'sluj', klaster: 'klaster', dul: 'dul', vzducholod: 'vzducholod', tovarna: 'tovarna' };
  const pricinaText = k => PRICINY[k] ?? (V.PASTI[k] ? V.PASTI[k].smrt : V.NEPRATELE[k] ? V.NEPRATELE[k].smrt : V.BOSS && V.BOSS[k] ? V.BOSS[k].smrt : '');

  // ---------- deník pastí (pamatuje si prohlížeč) ----------
  const KLIC_DENIK = 'webapp_hra_vrana_denik';
  let denik = new Set();
  try { denik = new Set(JSON.parse(localStorage.getItem(KLIC_DENIK) || '[]')); } catch (e) { /* bez úložiště */ }
  function zapisDoDeniku(druh) {
    if (!V.PASTI[druh] || denik.has(druh)) return;
    denik.add(druh);
    try { localStorage.setItem(KLIC_DENIK, JSON.stringify([...denik])); } catch (e) { /* bez úložiště */ }
    rekni('Nová past v deníku: ' + V.PASTI[druh].nazev, 3);
  }
  function vyplnDenik() {
    const el = document.getElementById('denik');
    if (!el) return;
    const druhy = Object.keys(V.PASTI);
    el.innerHTML = '';
    const h = document.createElement('div'); h.className = 'denik-hlava';
    h.textContent = `Odhaleno ${druhy.filter(d => denik.has(d)).length} z ${druhy.length} pastí`;
    el.appendChild(h);
    for (const d of druhy) {
      const P = V.PASTI[d], z = document.createElement('div');
      z.className = 'denik-zaznam' + (denik.has(d) ? '' : ' neznama');
      if (denik.has(d)) {
        z.innerHTML = '<b></b><div class="poznas"><span>Poznáš ji:</span> </div><div class="reseni"><span>Jak na ni:</span> </div>';
        z.querySelector('b').textContent = P.nazev;
        z.querySelector('.poznas').append(P.poznas);
        z.querySelector('.reseni').append(P.reseni);
      } else z.textContent = '??? – zatím neodhalená';
      el.appendChild(z);
    }
  }
  const rekni = (text, t) => { hlaska = { text, t: t || 2.5 }; };

  // ---------- nastavení (pamatuje si prohlížeč) ----------
  const KLIC_NAST = 'webapp_hra_vrana_nastaveni';
  const VYCHOZI_KLAVESY = {
    vlevo: ['ArrowLeft', 'KeyA'], vpravo: ['ArrowRight', 'KeyD'], nahoru: ['ArrowUp', 'KeyW'], dolu: ['ArrowDown', 'KeyS'],
    skok: ['Space'], strelba: ['KeyX', 'KeyJ'], dynamit: ['KeyC', 'KeyK'], hul: ['KeyV', 'KeyL'],
  };
  const NAZVY_AKCI = { vlevo: 'Vlevo', vpravo: 'Vpravo', nahoru: 'Nahoru / skok / žebřík', dolu: 'Dolů / plazení', skok: 'Skok', strelba: 'Revolver', dynamit: 'Dynamit', hul: 'Hůl' };
  let nastaveni = { rezim: 'pratelsky', zpomaleni: false, dotyk: 'auto', klavesy: {} };
  try { nastaveni = Object.assign(nastaveni, JSON.parse(localStorage.getItem(KLIC_NAST) || '{}')); } catch (e) { /* bez úložiště */ }
  const ulozNastaveni = () => { try { localStorage.setItem(KLIC_NAST, JSON.stringify(nastaveni)); } catch (e) { /* bez úložiště */ } };
  let KLAVESY = {};
  function sestavKlavesy() {
    KLAVESY = {};
    for (const [akce, kody] of Object.entries(VYCHOZI_KLAVESY)) for (const k of (nastaveni.klavesy[akce] || kody)) KLAVESY[k] = akce;
  }
  sestavKlavesy();
  const nazevKlavesy = c => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'mezerník', Enter: 'Enter',
    ShiftLeft: 'Shift', ShiftRight: 'pravý Shift', ControlLeft: 'Ctrl', ControlRight: 'pravý Ctrl', AltLeft: 'Alt' })[c]
    || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'num ');
  let cekaNaKlavesu = null;   // akce, které se právě přiřazuje klávesa

  // ---------- výprava: pět světů, postup a rekordy ----------
  const VYPRAVA = [
    { id: 'sluj', nazev: 'Sluj pašeráků', popis: 'Krasové jeskyně, pašerácké stezky a podzemní řeka.', x: 48, y: 128 },
    { id: 'klaster', nazev: 'Zatopený klášter', popis: 'Krypty, kostnice a varhany, které hrají samy.', x: 108, y: 84 },
    { id: 'dul', nazev: 'Solný důl', popis: 'Těžní klece, vozíky a sesuvy ve tmě.', x: 168, y: 124 },
    { id: 'vzducholod', nazev: 'Vzducholoď', popis: 'Gondola, trup a vrtule nad mraky.', x: 228, y: 72 },
    { id: 'tovarna', nazev: 'Hodinářova továrna', popis: 'Ozubená kola, závaží a mechaničtí strážci.', x: 284, y: 116 },
  ];
  const KLIC_POSTUP = 'webapp_hra_vrana_postup';
  let postup = { hotovo: {} };
  try { postup = Object.assign(postup, JSON.parse(localStorage.getItem(KLIC_POSTUP) || '{}')); } catch (e) { /* bez úložiště */ }
  const ulozPostup = () => { try { localStorage.setItem(KLIC_POSTUP, JSON.stringify(postup)); } catch (e) { /* bez úložiště */ } };
  const existuje = id => V.SVETY.some(s => s.id === id);
  const odemceny = i => i === 0 || !!postup.hotovo[VYPRAVA[i - 1].id];
  const rekordy = {};
  function rekord(id) {
    if (nastaveni.rezim === 'klasika') id += '_klasika';   // rekordy se vedou zvlášť pro každý režim
    if (!rekordy[id] && typeof Rekord !== 'undefined') rekordy[id] = {
      body: Rekord.sleduj('webapp_hra_vrana_body_' + id, { popisek: 'Nejvíc bodů' }),
      cas: Rekord.sleduj('webapp_hra_vrana_cas_' + id, { vyssiLepsi: false, popisek: 'Nejlepší čas', format: v => casText(v) }),
    };
    return rekordy[id];
  }
  const casText = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  let mapaVyber = 0, souhrn = null, konecCas = 0, zaverCas = 0;

  function novaHra(idx) {
    if (typeof idx === 'number') svetIdx = idx;
    st = V.nactiSvet(V.SVETY[svetIdx], { rezim: nastaveni.rezim });
    faze = 'hra'; pauza = false; pozadiKlic = null; hlaska = null; castice.length = 0; konecCas = 0;
    if (V.hudba) V.hudba.hraj(HUDBA_SVETA[st.id] || 'sluj');
    obnovStav();
  }
  function vyraz(i) {
    const v = VYPRAVA[i];
    if (!odemceny(i) || !existuje(v.id)) { if (V.zvuk) V.zvuk.hraj('naprazdno'); return; }
    novaHra(V.SVETY.findIndex(s => s.id === v.id));
  }
  function naMapu() {
    if (faze === 'souhrn' && st && st.id === 'tovarna' && VYPRAVA.every(v => postup.hotovo[v.id]) && !postup.zaverVidel) {
      postup.zaverVidel = true; ulozPostup(); faze = 'zaver'; zaverCas = 0; obnovStav(); return;
    }
    faze = 'mapa'; pauza = false;
    if (st) { const i = VYPRAVA.findIndex(v => v.id === st.id); if (i >= 0) mapaVyber = postup.hotovo[st.id] && i + 1 < VYPRAVA.length && existuje(VYPRAVA[i + 1].id) ? i + 1 : i; }
    if (V.hudba) V.hudba.hraj('sluj');
    obnovStav();
  }
  function konecSveta() {
    const kampan = VYPRAVA.some(v => v.id === st.id);
    if (st.konec === 'prohra') { faze = 'konec'; souhrn = { body: st.body, kampan }; obnovStav(); return; }
    const poklady = st.predmety.filter(p => p.body);
    const bonus = Math.max(0, st.zivoty) * 200;
    const s = { body: st.body + bonus, bonus, zaklad: st.body, cas: st.cas, umrti: st.umrti, kampan, nazev: st.nazev,
      sebrano: poklady.filter(p => p.sebrano).length, celkem: poklady.length, rekBody: false, rekCas: false };
    if (kampan) {
      const r = rekord(st.id);
      if (r) { s.rekBody = r.body.zapis(s.body); s.rekCas = r.cas.zapis(Math.round(s.cas)); }
      const b = postup.hotovo[st.id] || {};
      postup.hotovo[st.id] = { body: Math.max(b.body || 0, s.body), cas: Math.min(b.cas || 1e9, Math.round(s.cas)),
        umrti: Math.min(b.umrti ?? 1e9, s.umrti), poklady: Math.max(b.poklady || 0, s.sebrano), celkem: s.celkem };
      ulozPostup();
      s.dilu = VYPRAVA.filter(v => postup.hotovo[v.id]).length;
    }
    souhrn = s; faze = 'souhrn'; obnovStav();
  }

  // ---------- obrazovka světa (předkreslená) ----------
  function predkresli(klic) {
    const [rx, ry] = klic.split(',').map(Number);
    const c = pozadi || document.createElement('canvas');
    c.width = SW * K; c.height = SH * K;
    const p = c.getContext('2d');
    p.setTransform(K, 0, 0, K, 0, 0);
    // vzdálená stěna jeskyně: malba z Codexu, jinak přechod a skvrny
    const G = V.GRAFIKA, sada = (V.SVET_GRAFIKA && V.SVET_GRAFIKA[st.id]) || 'sluj';
    const malba = G && G.obraz('pozadi_' + sada);
    const vzSkala = G && G.vzor(p, sada + '_skala'), vzKrehka = G && G.vzor(p, sada + '_krehka');
    const gr = p.createLinearGradient(0, 0, 0, SH);
    gr.addColorStop(0, '#1b1712'); gr.addColorStop(1, '#0c0a08');
    p.fillStyle = gr; p.fillRect(0, 0, SW, SH);
    if (malba) p.drawImage(malba, 0, 0, SW, SH);
    for (let i = 0; i < (malba ? 0 : 90); i++) {
      const x = hash(i + rx * 97, ry * 31) * SW, y = hash(i * 7, rx + ry * 13) * SH;
      p.fillStyle = `rgba(70,58,44,${0.08 + hash(i, 3) * 0.12})`;
      p.fillRect(x | 0, y | 0, 2 + (hash(i, 5) * 10 | 0), 1 + (hash(i, 9) * 3 | 0));
    }
    const ox = rx * V.SL, oy = ry * V.RA;
    const dl = (x, y) => V.dlazdice(st, ox + x, oy + y);
    for (let y = 0; y < V.RA; y++) for (let x = 0; x < V.SL; x++) {
      const c2 = dl(x, y), px = x * T, py = y * T, n = hash(ox + x, oy + y);
      if (V.kresliDlazdiciPasti(p, c2, px, py, n)) continue;
      if (c2 === '#' || c2 === 'X') {
        const sk = c => c === '#' || c === 'X' || 'SvO_~'.includes(c);
        const tma = c2 === '#' && sk(dl(x, y - 1)) && sk(dl(x, y + 1)) && sk(dl(x - 1, y)) && sk(dl(x + 1, y));
        const vz = c2 === 'X' ? vzKrehka : vzSkala;
        if (vz) {
          p.fillStyle = vz; p.fillRect(px, py, T, T);
          if (tma) { p.fillStyle = 'rgba(10,8,6,.55)'; p.fillRect(px, py, T, T); }
        } else {
          p.fillStyle = tma ? (n < 0.5 ? '#2a231b' : '#2e261d') : (n < 0.33 ? '#5a4a38' : n < 0.66 ? '#544433' : '#4e3f30');
          p.fillRect(px, py, T, T);
        }
        if (!tma && !vz) {
          p.fillStyle = 'rgba(0,0,0,.22)'; p.fillRect(px + (n * 5 | 0), py + ((n * 37) % 6 | 0), 2, 1);
          p.fillStyle = 'rgba(255,230,190,.08)'; p.fillRect(px + ((n * 53) % 6 | 0), py + ((n * 17) % 6 | 0), 2, 1);
        }
        // hrany: světlý povrch nahoře, stín dole a vpravo (s texturou jemnější)
        const tl = vz ? 0.5 : 1;
        if (!sk(dl(x, y - 1))) { p.fillStyle = vz ? 'rgba(230,205,160,.55)' : '#7d6a4f'; p.fillRect(px, py, T, tl); p.fillStyle = vz ? 'rgba(180,150,110,.35)' : '#665540'; p.fillRect(px, py + tl, T, tl); }
        if (!sk(dl(x, y + 1))) { p.fillStyle = vz ? 'rgba(0,0,0,.55)' : '#211a13'; p.fillRect(px, py + T - tl, T, tl); }
        if (!sk(dl(x - 1, y))) { p.fillStyle = 'rgba(255,230,190,.10)'; p.fillRect(px, py, tl, T); }
        if (!sk(dl(x + 1, y))) { p.fillStyle = 'rgba(0,0,0,.3)'; p.fillRect(px + T - tl, py, tl, T); }
        if (c2 === 'X' && !vzKrehka) {
          // křehká skála: světlejší, rozpraskaná (nápověda pro dynamit)
          p.fillStyle = 'rgba(255,220,170,.10)'; p.fillRect(px, py, T, T);
          p.fillStyle = '#1a130c';
          const v = (ox + x + oy + y) % 3;
          if (v === 0) { p.fillRect(px + 1, py + 2, 3, 1); p.fillRect(px + 3, py + 3, 1, 2); p.fillRect(px + 4, py + 5, 3, 1); }
          else if (v === 1) { p.fillRect(px + 2, py + 1, 1, 3); p.fillRect(px + 3, py + 4, 3, 1); p.fillRect(px + 6, py + 5, 1, 2); }
          else { p.fillRect(px, py + 4, 3, 1); p.fillRect(px + 3, py + 3, 2, 1); p.fillRect(px + 5, py + 1, 1, 2); }
        }
      } else if (c2 === '=' && G && G.obd(p, 'prkno', px, py - 0.5, T, 4)) {
        // prkno z archu
      } else if (c2 === '|' && G && G.obd(p, 'zebrik', px - 0.5, py, T + 1, T)) {
        // žebřík z archu
      } else if ((c2 === 'L' || c2 === 'l') && G && G.obd(p, c2 === 'L' ? 'pakaL' : 'pakaP', px, py, T, T)) {
        // páka z archu
      } else if (c2 === '=') {
        p.fillStyle = '#7a5530'; p.fillRect(px, py, T, 3);
        p.fillStyle = '#5a3d22'; p.fillRect(px, py + 3, T, 1);
        p.fillStyle = '#9a7040'; p.fillRect(px, py, T, 1);
        if ((ox + x) % 3 === 0) { p.fillStyle = '#c0b090'; p.fillRect(px + 1, py + 1, 1, 1); }
      } else if (c2 === '|') {
        p.fillStyle = '#6b4a2a'; p.fillRect(px + 1, py, 1, T); p.fillRect(px + 6, py, 1, T);
        p.fillStyle = '#8a6238'; p.fillRect(px + 1, py + 2, 6, 1); p.fillRect(px + 1, py + 6, 6, 1);
      } else if (c2 === 'G' || c2 === 'g') {
        // mříž: zavřená = svislé tyče; otevřená = vytažená ke stropu (jen hroty)
        const delka = c2 === 'G' ? T : (dl(x, y - 1) !== 'G' && dl(x, y - 1) !== 'g' ? 2 : 0);
        if (delka) {
          p.fillStyle = '#4a4e55'; p.fillRect(px + 1, py, 1, delka); p.fillRect(px + 5, py, 1, delka);
          p.fillStyle = '#7d838c'; p.fillRect(px + 2, py, 1, delka); p.fillRect(px + 6, py, 1, delka);
          if (c2 === 'G' && (oy + y) % 3 === 0) { p.fillStyle = '#5c6168'; p.fillRect(px, py + 3, T, 2); }
          if (c2 === 'G' && dl(x, y + 1) !== 'G') { p.fillStyle = '#9aa0a8'; p.fillRect(px + 1, py + T - 2, 2, 2); p.fillRect(px + 5, py + T - 2, 2, 2); }
        }
      } else if (c2 === 'L' || c2 === 'l') {
        // páka u podlahy: L = dolů (mříž zavřená), l = nahoru
        p.fillStyle = '#3a3a40'; p.fillRect(px + 1, py + T - 2, 6, 2);
        p.fillStyle = '#6b4a2a';
        if (c2 === 'L') { p.fillRect(px + 2, py + 5, 1, 1); p.fillRect(px + 3, py + 6, 1, 1); p.fillRect(px + 1, py + 4, 1, 1); }
        else { p.fillRect(px + 5, py + 5, 1, 1); p.fillRect(px + 4, py + 6, 1, 1); p.fillRect(px + 6, py + 4, 1, 1); }
        p.fillStyle = '#c04030'; p.fillRect(c2 === 'L' ? px : px + 6, py + 3, 2, 2);
      } else if (c2 === '^') {
        p.fillStyle = '#3a3a40'; p.fillRect(px, py + T - 2, T, 2);
        for (let k = 0; k < 2; k++) {
          const sx = px + k * 4;
          p.fillStyle = '#9aa0a8'; p.fillRect(sx + 1, py + 3, 2, 4); p.fillRect(sx + 2, py + 1, 1, 2);
          p.fillStyle = '#d8dde2'; p.fillRect(sx + 1, py + 3, 1, 3);
          p.fillStyle = '#7a2018'; if (n > 0.6) p.fillRect(sx + 2, py + 1, 1, 1);
        }
      }
    }
    V.kresliStopyPasti(p, st, rx, ry);
    // výzdoba obrazovky (okna, lavice, rakve…) – kulisy za vším ostatním
    const m = st.mistnosti[klic];
    if (G && m && m.ozdoby) for (const [tx, ty, sn] of m.ozdoby) G.snimek(p, sn, tx * T + T / 2, (ty + 1) * T, 1, { alfa: sn === 'okno' ? 0.85 : 1 });
    // východy ze světa
    for (const c3 of st.cile) {
      const x = c3.x - rx * SW, y = c3.y - ry * SH;
      if (x < -T || x > SW || y < -2 * T || y > SH) continue;
      p.fillStyle = '#e8c070'; p.fillRect(x - 2, y - 2, T + 4, 2 * T + 2);
      p.fillStyle = '#fff2c0'; p.fillRect(x, y, T, 2 * T);
    }
    pozadi = c; pozadiKlic = klic; pozadiVerze = st.verze;
  }

  // ---------- hrdina (Kryštof Vrána: placatá čepice, kožená bunda, brašna) ----------
  const BARVY = { cepice: '#6e6a62', cepiceT: '#4e4a44', vlasy: '#14110e', kuze: '#e0b48a', bunda: '#7b4a26', bundaT: '#5c361b', kalhoty: '#3c4a34', boty: '#2a1d14', brasna: '#a07840', remen: '#4a3018' };
  // hrdina z atlasu (Codex); vrací false, když grafika ještě není načtená
  function hrdinaObr(h, ox, oy) {
    const G = V.GRAFIKA;
    if (!G || !G.ma('stoji')) return false;
    const cx = h.x + h.w / 2 - ox, pata = h.y + h.h - oy;
    let sn = 'stoji';
    const o = {};
    if (h.mrtvy > 0) { if ((h.mrtvy * 10 | 0) % 2 === 0) return true; sn = 'mrtvy'; }
    else if (h.leze) sn = (h.krok / 6 | 0) % 2 ? 'leze2' : 'leze1';
    else if (h.plazi) sn = (h.krok / 5 | 0) % 2 ? 'plazi2' : 'plazi1';
    else if (h.hul > 0) { sn = 'hul'; o.kotva = 'zada'; o.zada = 7; }
    else if (h.strelba > 0) { sn = 'miri'; o.kotva = 'zada'; o.zada = 5; }
    else if (!h.naZemi && h.vy < -20) sn = 'skok';
    else if (!h.naZemi && h.vy > 160) sn = 'pada';
    else if (Math.abs(h.vx) > 5) sn = 'chuze' + (1 + ((h.krok / 7 | 0) % 4));
    G.snimek(g, sn, cx, pata, h.smer, o);
    if (sn === 'miri') {        // revolver v natažené ruce (zbraně v archu nejsou)
      const r = G.rozmer('miri'), x = cx + h.smer * (r[0] - o.zada - 2.5);
      g.fillStyle = '#1e1e22'; g.fillRect(h.smer > 0 ? x : x - 3.5, pata - 18.6, 3.5, 1.3); g.fillRect(h.smer > 0 ? x : x - 1, pata - 18, 1, 2);
    }
    return true;
  }
  function hrdina(h, ox, oy) {
    if (hrdinaObr(h, ox, oy)) return;
    const x = Math.round(h.x - ox), y = Math.round(h.y - oy), s = h.smer;
    const R = (dx, dy, w, hh, c) => { g.fillStyle = c; g.fillRect(s > 0 ? x + dx : x + h.w - dx - w, y + dy, w, hh); };
    if (h.mrtvy > 0) {
      // padá naznak a bliká
      if ((h.mrtvy * 10 | 0) % 2 === 0) return;
      const yy = y + h.h - 5;
      g.fillStyle = BARVY.bunda; g.fillRect(x - 6, yy, 12, 4);
      g.fillStyle = BARVY.kuze; g.fillRect(x + 6, yy, 4, 4);
      g.fillStyle = BARVY.cepice; g.fillRect(x + 9, yy - 1, 3, 3);
      g.fillStyle = BARVY.kalhoty; g.fillRect(x - 12, yy + 1, 6, 3);
      return;
    }
    if (h.plazi) {
      const f = (h.krok / 4 | 0) % 2;
      R(5, 2, 3, 3, BARVY.kuze); R(5, 1, 4, 2, BARVY.cepice);
      R(-4, 4, 10, 4, BARVY.bunda); R(-4, 4, 10, 1, BARVY.bundaT);
      R(-10, 6, 6, 3, BARVY.kalhoty); R(-12, 7 + f, 2, 2, BARVY.boty);
      R(6, 7 - f, 3, 2, BARVY.kuze);
      return;
    }
    if (h.leze) {
      const f = (h.krok / 5 | 0) % 2;
      g.fillStyle = BARVY.cepice; g.fillRect(x + 1, y, 6, 3);
      g.fillStyle = BARVY.vlasy; g.fillRect(x + 1, y + 3, 6, 3);
      g.fillStyle = BARVY.bunda; g.fillRect(x, y + 6, 8, 7);
      g.fillStyle = BARVY.brasna; g.fillRect(x + 5, y + 10, 3, 3);
      g.fillStyle = BARVY.kuze; g.fillRect(x - 1, y + (f ? 4 : 7), 2, 2); g.fillRect(x + 7, y + (f ? 7 : 4), 2, 2);
      g.fillStyle = BARVY.kalhoty; g.fillRect(x + 1, y + 13, 3, f ? 5 : 6); g.fillRect(x + 4, y + 13, 3, f ? 6 : 5);
      g.fillStyle = BARVY.boty; g.fillRect(x + 1, y + (f ? 18 : 19), 3, 1); g.fillRect(x + 4, y + (f ? 19 : 18), 3, 1);
      return;
    }
    // hůl: vysunutá před hrdinu (ve stoje šikmo k zemi), revolver: natažená ruka + záblesk
    if (h.hul > 0) {
      const t = 1 - Math.abs((V.HUL.trvani - h.hul) / V.HUL.trvani * 2 - 1);   // 0 → 1 → 0
      const d = Math.round(3 + t * (V.HUL.dosah - 1));
      for (let i = 0; i < d; i++) R(7 + i, h.plazi ? 7 : 11 + Math.floor(i / 2), 1, 1, '#8a6238');
      R(6 + d, h.plazi ? 7 : 11 + Math.floor(d / 2), 1, 1, '#c8a070');
    }
    if (h.strelba > 0 && !h.plazi) { R(6, 9, 4, 2, BARVY.bundaT); R(9, 8, 3, 2, '#2a2a2e'); }
    const ve = !h.naZemi && Math.abs(h.vy) > 30;
    const f = ve ? 1 : Math.abs(h.vx) > 5 ? (h.krok / 5 | 0) % 4 : 0;
    // čepice s kšiltem dopředu
    R(1, 0, 6, 2, BARVY.cepice); R(6, 2, 3, 1, BARVY.cepiceT); R(1, 2, 5, 1, BARVY.cepice);
    // hlava
    R(1, 3, 2, 3, BARVY.vlasy); R(3, 3, 4, 4, BARVY.kuze); R(6, 4, 1, 1, '#2a1a10');
    // bunda + brašna
    R(1, 7, 6, 7, BARVY.bunda); R(1, 7, 1, 7, BARVY.bundaT); R(2, 7, 1, 1, BARVY.remen); R(3, 8, 1, 1, BARVY.remen); R(4, 9, 1, 1, BARVY.remen);
    R(0, 11, 3, 3, BARVY.brasna);
    // ruka
    const ruka = f === 1 ? 2 : f === 3 ? -1 : 0;
    R(4 + ruka, 9, 2, 4, BARVY.bundaT); R(4 + ruka, 13, 2, 1, BARVY.kuze);
    // nohy
    const kroky = [[0, 0], [2, -2], [0, 0], [-2, 2]][f];
    R(2 + kroky[0], 14, 2, 5, BARVY.kalhoty); R(4 + kroky[1], 14, 2, 5, BARVY.kalhoty);
    R(2 + kroky[0], 19, 3, 1, BARVY.boty); R(4 + kroky[1], 19, 3, 1, BARVY.boty);
    if (ve) { R(1, 14, 2, 4, BARVY.kalhoty); R(5, 13, 2, 4, BARVY.kalhoty); }
  }

  // ---------- pruh dole ----------
  function pruh() {
    g.fillStyle = '#0d0b09'; g.fillRect(0, SH, W, HUD);
    g.fillStyle = '#3a2f22'; g.fillRect(0, SH, W, 1);
    g.font = '8px monospace'; g.textBaseline = 'middle';
    // životy = malé čepice
    const mnoho = st.zivoty > 6;   // víc životů = jedna čepice a číslo
    if (mnoho) { g.fillStyle = '#e8dcc0'; g.font = '8px monospace'; g.fillText('×' + st.zivoty, 16, SH + 9); }
    for (let i = 0; i < (mnoho ? 1 : Math.max(0, st.zivoty)); i++) {
      const x = 6 + i * 10, y = SH + 8;
      g.fillStyle = BARVY.cepice; g.fillRect(x, y, 6, 2); g.fillStyle = BARVY.cepiceT; g.fillRect(x + 5, y + 2, 3, 1);
      g.fillStyle = BARVY.kuze; g.fillRect(x + 1, y + 3, 4, 3);
    }
    // zásoby a body
    const zx = 76, zy = SH + 6;
    g.fillStyle = '#c8a040'; g.fillRect(zx, zy + 2, 2, 4); g.fillStyle = '#e8d8a0'; g.fillRect(zx, zy + 1, 2, 1);
    g.fillStyle = '#e8dcc0'; g.fillText('×' + st.zasoby.naboje, zx + 4, SH + 9);
    g.fillStyle = '#b03028'; g.fillRect(zx + 24, zy + 1, 3, 6); g.fillStyle = '#e8c070'; g.fillRect(zx + 25, zy - 1, 1, 2);
    g.fillStyle = '#e8dcc0'; g.fillText('×' + st.zasoby.dynamit, zx + 30, SH + 9);
    g.fillStyle = '#e8b860'; g.fillText(String(st.body).padStart(6, '0'), zx + 52, SH + 9);
    const m = st.mistnosti[st.mistnost];
    g.fillStyle = '#c8b89a'; g.textAlign = 'right';
    g.fillText(m ? m.nazev : '', W - 6, SH + 9);
    g.fillStyle = '#7d705c';
    const hl = hlaska && hlaska.t > 0;
    if (!hl) g.fillText(st.nazev + ' · obrazovka ' + st.navstivene.size + '/' + Object.keys(st.mistnosti).length, W - 6, SH + 18);
    g.textAlign = 'left';
    if (hl) { g.fillStyle = '#e0a060'; g.fillText(hlaska.text, 6, SH + 18); }
  }

  // ---------- tma: světlo lampy kolem hrdiny (a plamínky ozdob, výbuchy) ----------
  let tmaPlatno = null;
  function kresliTmu(ox, oy) {
    if (!tmaPlatno) tmaPlatno = document.createElement('canvas');
    if (tmaPlatno.width !== SW * K) { tmaPlatno.width = SW * K; tmaPlatno.height = SH * K; }
    const t = tmaPlatno.getContext('2d');
    t.setTransform(K, 0, 0, K, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, SW, SH);
    t.fillStyle = `rgba(4,3,2,${0.94 - svetlo * 3})`; t.fillRect(0, 0, SW, SH);
    t.globalCompositeOperation = 'destination-out';
    const svetla = [];
    const h = st.hrac, mih = Math.sin(performance.now() / 90) * 1.5;
    svetla.push([h.x + h.w / 2 - ox, h.y + 6 - oy, 72 + mih]);
    const m = st.mistnosti[st.mistnost];
    for (const [tx, ty, sn] of m.ozdoby || []) if (sn === 'lampa' || sn === 'svicen' || sn === 'lucerna') svetla.push([tx * T + T / 2 - (ox % SW), ty * T - (oy % SH), 34]);
    for (const n of st.naloze) svetla.push([n.x - ox, n.y - oy, 14]);
    for (const [x, y, r] of svetla) {
      const gr = t.createRadialGradient(x, y, r * 0.35, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      t.fillStyle = gr; t.beginPath(); t.arc(x, y, r, 0, Math.PI * 2); t.fill();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(tmaPlatno, 0, 0); g.restore();
  }

  // ---------- předměty, nálože, částice ----------
  function predmety(ox, oy) {
    const t = performance.now() / 1000;
    for (const p of st.predmety) {
      if (p.sebrano) continue;
      const x = Math.round(p.x - ox), y = Math.round(p.y - oy + Math.sin(t * 3 + p.id) * 1.2);
      if (x < -T || x > SW || y < -T || y > SH) continue;
      if (p.druh === 'naboje') {           // krabička nábojů
        g.fillStyle = '#5a4a20'; g.fillRect(x + 1, y + 3, 6, 5); g.fillStyle = '#7a6a30'; g.fillRect(x + 1, y + 3, 6, 1);
        g.fillStyle = '#e8d8a0'; g.fillRect(x + 2, y + 1, 1, 2); g.fillRect(x + 4, y + 1, 1, 2);
      } else if (p.druh === 'dynamit') {   // svazek tří patron
        g.fillStyle = '#b03028'; g.fillRect(x + 1, y + 3, 2, 5); g.fillRect(x + 3, y + 2, 2, 6); g.fillRect(x + 5, y + 3, 2, 5);
        g.fillStyle = '#d8c8a0'; g.fillRect(x + 1, y + 5, 6, 1);
        g.fillStyle = '#e8c070'; g.fillRect(x + 4, y, 1, 2);
      } else if ((p.druh === 'mince' || p.druh === 'artefakt') && V.GRAFIKA && V.GRAFIKA.snimek(g, p.druh === 'mince' ? 'mince' : 'soska', x + 4, y + 8, 1, {})) {
        if (p.druh === 'artefakt' && (t * 3 | 0) % 3 === 0) { g.fillStyle = '#ffffff'; g.fillRect(x + 6, y + 1, 1, 1); }
      } else if (p.druh === 'mince') {
        const w = Math.abs(Math.cos(t * 4 + p.id)) * 3 + 1;
        g.fillStyle = '#c89020'; g.fillRect(Math.round(x + 4 - w), y + 2, Math.round(w * 2), 5);
        g.fillStyle = '#ffe080'; g.fillRect(Math.round(x + 4 - w / 2), y + 3, 1, 2);
      } else if (p.druh === 'artefakt') {  // soška ptáka z tyrkysu
        g.fillStyle = '#2a8a80'; g.fillRect(x + 2, y + 2, 4, 5); g.fillRect(x + 5, y + 1, 2, 2);
        g.fillStyle = '#e8b860'; g.fillRect(x + 7, y + 2, 1, 1); g.fillRect(x + 1, y + 7, 6, 1);
        g.fillStyle = '#80e0d0'; g.fillRect(x + 3, y + 3, 1, 1);
        if ((t * 3 | 0) % 3 === 0) { g.fillStyle = '#ffffff'; g.fillRect(x + 6, y + 1, 1, 1); }
      }
    }
  }
  function naloz(n, ox, oy) {
    const x = Math.round(n.x - ox), y = Math.round(n.y - oy);
    g.fillStyle = '#b03028'; g.fillRect(x, y + 1, n.w, n.h - 1);
    g.fillStyle = '#d8c8a0'; g.fillRect(x, y + 3, n.w, 1);
    g.fillStyle = '#3a2a1a'; g.fillRect(x + 2, y - 2, 1, 3);
    // jiskra na doutnáku – čím blíž výbuchu, tím rychleji bliká
    const f = n.t < 0.7 ? 16 : 6;
    if ((performance.now() / 1000 * f | 0) % 2) { g.fillStyle = '#fff2a0'; g.fillRect(x + 1, y - 4, 3, 2); g.fillStyle = '#ff8030'; g.fillRect(x + 2, y - 3, 1, 1); }
  }
  function pridej(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = (o.v || 60) * (0.3 + Math.random() * 0.7);
      castice.push({ x, y, vx: Math.cos(u) * v, vy: Math.sin(u) * v - (o.vzhuru || 0), t: o.t * (0.5 + Math.random() * 0.5), g: o.g ?? 300, barvy: o.barvy, vel: o.vel || 1 });
    }
  }
  function krokCastic(dt) {
    for (let i = castice.length - 1; i >= 0; i--) {
      const c = castice[i];
      c.t -= dt; if (c.t <= 0 || c.text && c.t <= 0) { castice.splice(i, 1); continue; }
      c.vy += c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    }
  }
  function kresliCastice(ox, oy) {
    for (const c of castice) {
      if (c.text) {
        g.font = '8px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#000'; g.fillText(c.text, Math.round(c.x - ox) + 1, Math.round(c.y - oy) + 1);
        g.fillStyle = c.barvy; g.fillText(c.text, Math.round(c.x - ox), Math.round(c.y - oy));
        g.textAlign = 'left';
        continue;
      }
      g.fillStyle = c.barvy[(c.t * 20 | 0) % c.barvy.length];
      g.fillRect(Math.round(c.x - ox), Math.round(c.y - oy), c.vel, c.vel);
    }
  }
  const textCastice = (x, y, text, barva) => castice.push({ x, y, vx: 0, vy: -24, g: 0, t: 1.1, text, barvy: barva || '#ffe080' });

  // ---------- obrazovky mimo hru ----------
  function tmavePozadi(sila) {
    const ti = V.GRAFIKA && V.GRAFIKA.obraz('titul');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1d1710'); gr.addColorStop(1, '#070605');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (ti) { g.globalAlpha = 1 - sila; g.drawImage(ti, 0, 0, W, H); g.globalAlpha = 1; }
  }
  function text(t, x, y, barva, vel, zarovnani) {
    g.font = (vel || 8) + 'px monospace'; g.textAlign = zarovnani || 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#000'; g.fillText(t, x + 0.6, y + 0.6);
    g.fillStyle = barva || '#e8dcc0'; g.fillText(t, x, y);
    g.textAlign = 'left';
  }
  const blik = () => (Math.floor(performance.now() / 500) % 2) === 0;

  function kresliMapu() {
    tmavePozadi(0.82);
    // pergamenová skvrna pod mapou
    g.fillStyle = 'rgba(200,170,110,.07)'; g.fillRect(14, 34, W - 28, 112);
    napis('MAPA VÝPRAVY', 14, '#e8b860', 12);
    const dilu = VYPRAVA.filter(v => postup.hotovo[v.id]).length;
    text('Díly Ptačí masky: ' + dilu + '/5', W - 10, 14, '#80e0d0', 7, 'right');
    // stezka
    g.fillStyle = '#8a7050';
    for (let i = 0; i + 1 < VYPRAVA.length; i++) {
      const a = VYPRAVA[i], b = VYPRAVA[i + 1], n = 18;
      for (let k = 1; k < n; k++) if (k % 2) g.fillRect(a.x + (b.x - a.x) * k / n - 0.7, a.y + (b.y - a.y) * k / n - 0.7, 1.4, 1.4);
    }
    const t = performance.now() / 1000;
    VYPRAVA.forEach((v, i) => {
      const hotovo = !!postup.hotovo[v.id], otevreno = odemceny(i) && existuje(v.id);
      const r = 8;
      g.beginPath(); g.arc(v.x, v.y, r + (i === mapaVyber ? 1.5 + Math.sin(t * 5) * 0.6 : 0), 0, Math.PI * 2);
      g.fillStyle = hotovo ? '#c89a40' : otevreno ? '#7a5a30' : '#3a3530'; g.fill();
      g.lineWidth = i === mapaVyber ? 1.2 : 0.6; g.strokeStyle = i === mapaVyber ? '#fff0c0' : '#1a140e'; g.stroke();
      text(String(i + 1), v.x, v.y + 0.3, hotovo ? '#2a1a08' : otevreno ? '#f0e0b0' : '#7a7068', 8, 'center');
      if (hotovo) { g.fillStyle = '#80e0d0'; g.fillRect(v.x + 5, v.y - 9, 3, 3); }   // díl masky
      text(v.nazev, v.x, v.y + 15, i === mapaVyber ? '#f0e0b0' : '#a89878', 6, 'center');
    });
    // panel s popisem vybraného světa
    const v = VYPRAVA[mapaVyber], hotovo = postup.hotovo[v.id], otevreno = odemceny(mapaVyber), ex = existuje(v.id);
    g.fillStyle = 'rgba(10,8,6,.78)'; g.fillRect(10, 150, W - 20, 44);
    g.strokeStyle = '#5a4a38'; g.lineWidth = 0.5; g.strokeRect(10, 150, W - 20, 44);
    text((mapaVyber + 1) + '. ' + v.nazev, 16, 158, '#e8b860', 8);
    text(v.popis, 16, 168, '#c8b89a', 6);
    if (!ex) text('Připravuje se – tenhle svět teprve vzniká.', 16, 178, '#8d806a', 6);
    else if (!otevreno) text('Zamčeno – nejdřív projdi předchozí svět.', 16, 178, '#8d806a', 6);
    else if (hotovo) text(`Rekord: ${hotovo.body} b. · ${casText(hotovo.cas)} · smrtí ${hotovo.umrti} · poklady ${hotovo.poklady}/${hotovo.celkem}`, 16, 178, '#b8a888', 6);
    else text('Neprozkoumáno.', 16, 178, '#b8a888', 6);
    text(ex && otevreno ? (blik() ? 'Enter = vyrazit' : '') : '', W - 16, 188, '#f0e0b0', 7, 'right');
    text('←→ výběr · Esc titul · režim: ' + (nastaveni.rezim === 'klasika' ? 'Klasika' : 'Přátelský') + (nastaveni.zpomaleni ? ' · 75 %' : ''), 16, 188, '#7d705c', 6);
  }

  function kresliSouhrn() {
    tmavePozadi(0.7);
    const s = souhrn;
    napis('VÝCHOD NALEZEN', 26, '#e8b860', 16);
    napis(s.nazev, 44, '#c8b89a', 8);
    const radky = [
      ['Body za cestu', String(s.zaklad)], ['Bonus za životy', '+' + s.bonus], ['Celkem', s.body + (s.rekBody ? '  NOVÝ REKORD' : '')],
      ['Čas', casText(s.cas) + (s.rekCas ? '  NOVÝ REKORD' : '')], ['Smrtí', String(s.umrti)], ['Poklady', s.sebrano + ' / ' + s.celkem],
    ];
    radky.forEach(([a, b], i) => {
      text(a, 90, 64 + i * 12, '#b8a888', 7);
      text(b, 230, 64 + i * 12, b.includes('REKORD') ? '#80e0d0' : '#f0e0b0', 7, 'right');
    });
    if (s.kampan) napis('Díl Ptačí masky získán – máš ' + s.dilu + ' z 5.', 146, '#80e0d0', 7);
    napis(blik() ? 'Enter = na mapu výpravy' : '', 176, '#f0e0b0', 8);
  }

  function kresliZaver() {
    zaverCas += 1 / 60;
    const z = V.GRAFIKA && V.GRAFIKA.obraz('zaver');
    g.fillStyle = '#0a0806'; g.fillRect(0, 0, W, H);
    if (z) { g.globalAlpha = Math.min(1, zaverCas / 2); g.drawImage(z, 0, 0, W, H); g.globalAlpha = 1; }
    const gr = g.createLinearGradient(0, 0, 0, 70); gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, 70);
    if (zaverCas > 1) napis('PTAČÍ MASKA JE CELÁ', 22, '#80e0d0', 16);
    if (zaverCas > 2.5) napis('Pět světů, pět dílů. Kryštof Vrána se vrací domů – a pasti mu budou chybět.', 42, '#f0e0c0', 6);
    if (zaverCas > 4) {
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H - 34, W, 34);
      napis('Vrána v pasti · hra, světy a hudba: tvůrci webu · malby: Codex', H - 24, '#c8b89a', 6);
      napis(blik() ? 'Enter = na mapu výpravy' : '', H - 11, '#f0e0b0', 7);
    }
  }

  function kresliKonec() {
    tmavePozadi(0.85);
    g.fillStyle = 'rgba(60,0,0,.35)'; g.fillRect(0, 0, W, H);
    napis('KONEC VÝPRAVY', 70, '#e07050', 16);
    napis('Došly životy. Pasti si ale pamatuješ – a deník taky.', 96, '#c8b89a', 7);
    napis('Body: ' + souhrn.body, 112, '#f0e0b0', 8);
    napis(blik() ? 'Enter = na mapu výpravy' : '', 160, '#f0e0b0', 8);
  }

  function napis(text, y, barva, vel) {
    g.font = (vel || 8) + 'px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#000'; g.fillText(text, W / 2 + 1, y + 1);
    g.fillStyle = barva || '#e8dcc0'; g.fillText(text, W / 2, y);
    g.textAlign = 'left';
  }

  function vykresli() {
    g.setTransform(K, 0, 0, K, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (faze === 'titul') {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1d1710'); gr.addColorStop(1, '#070605');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const ti = V.GRAFIKA && V.GRAFIKA.obraz('titul');
      if (ti) {
        g.drawImage(ti, 0, 0, W, H);
        const z = g.createLinearGradient(0, 0, 0, H); z.addColorStop(0, 'rgba(0,0,0,.65)'); z.addColorStop(0.45, 'rgba(0,0,0,.15)'); z.addColorStop(0.75, 'rgba(0,0,0,.35)'); z.addColorStop(1, 'rgba(0,0,0,.85)');
        g.fillStyle = z; g.fillRect(0, 0, W, H);
      }
      napis('VRÁNA V PASTI', 26, '#e8b860', 20);
      napis('Kryštof Vrána, rok 1937. Pět dílů Ptačí masky.', 46, '#d8c8a8');
      napis('Každá past se dá přečíst – když se díváš.', 57, '#b8a888');
      napis((Math.floor(performance.now() / 500) % 2) ? 'Mezerník / Enter = začít' : '', 166, '#f0e0b0');
      napis('←→ chůze · ↑ / mezerník skok · ↑↓ žebřík · ↓ plazení', 180, '#c8b89a');
      napis('X revolver · C dynamit · V hůl', 191, '#c8b89a');
      return;
    }
    if (faze === 'mapa') return kresliMapu();
    if (faze === 'souhrn') return kresliSouhrn();
    if (faze === 'konec') return kresliKonec();
    if (faze === 'zaver') return kresliZaver();
    if (pozadiKlic !== st.mistnost) { predkresli(st.mistnost); zablesk = 0.12; castice.length = 0; }
    else if (pozadiVerze !== st.verze) predkresli(st.mistnost);
    const [rx, ry] = st.mistnost.split(',').map(Number);
    const ox = rx * SW, oy = ry * SH;
    const sx = otres > 0 ? Math.round((Math.random() - 0.5) * 3) : 0;
    g.setTransform(K, 0, 0, K, sx * K, 0);
    g.drawImage(pozadi, 0, 0, SW, SH);
    g.save(); g.beginPath(); g.rect(0, 0, SW, SH); g.clip();
    predmety(ox, oy);
    V.kresliPasti(g, st, ox, oy);
    V.kresliPlosiny(g, st, ox, oy);
    if (V.kresliBosse) V.kresliBosse(g, st, ox, oy);
    V.kresliNepratele(g, st, ox, oy);
    hrdina(st.hrac, ox, oy);
    V.kresliVodu(g, st, ox, oy);
    for (const n of st.naloze) naloz(n, ox, oy);
    g.fillStyle = '#fff0a0';
    for (const s2 of st.strely) g.fillRect(Math.round(s2.x - ox), Math.round(s2.y - oy), s2.w, s2.h);
    kresliCastice(ox, oy);
    g.restore();
    if (st.mistnosti[st.mistnost] && st.mistnosti[st.mistnost].tma) kresliTmu(ox, oy);
    if (svetlo > 0) { g.fillStyle = `rgba(255,220,150,${svetlo * 1.6})`; g.fillRect(0, 0, SW, SH); }
    g.setTransform(K, 0, 0, K, 0, 0);
    if (zablesk > 0) { g.fillStyle = `rgba(0,0,0,${zablesk / 0.12 * 0.8})`; g.fillRect(0, 0, SW, SH); }
    pruh();
    if (pauza) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, SW, SH); napis('PAUZA', SH / 2 - 6, '#f0e0b0', 14); napis('P = pokračovat', SH / 2 + 12); }
    if (st.konec === 'cil') { g.fillStyle = `rgba(0,0,0,${Math.min(0.6, konecCas)})`; g.fillRect(0, 0, SW, SH); napis('VÝCHOD NALEZEN', SH / 2 - 6, '#e8b860', 14); }
    if (st.konec === 'prohra') { g.fillStyle = `rgba(40,0,0,${Math.min(0.65, konecCas)})`; g.fillRect(0, 0, SW, SH); napis('POSLEDNÍ ŽIVOT…', SH / 2 - 6, '#e07050', 14); }
  }

  // ---------- smyčka ----------
  let posledni = 0, zasoba = 0;
  function smycka(t) {
    requestAnimationFrame(smycka);
    if (document.hidden) { posledni = t; return; }
    const dt = Math.min(0.1, (t - (posledni || t)) / 1000);
    posledni = t;
    ctiGamepad();
    if (faze === 'hra' && !pauza) {
      zasoba += dt * (nastaveni.zpomaleni ? 0.75 : 1);
      let n = 0;
      const vs = {};
      for (const k in vstup) vs[k] = vstup[k] || vstupDotyk[k] || vstupPad[k];
      while (zasoba >= V.DT && n < 6) {
        V.krok(st, vs); zasoba -= V.DT; n++;
        for (const u of st.udalosti) udalost(u);
        st.udalosti.length = 0;
      }
      if (n >= 6) zasoba = 0;
      zablesk = Math.max(0, zablesk - dt); otres = Math.max(0, otres - dt); svetlo = Math.max(0, svetlo - dt);
      krokCastic(dt);
      for (const q of st.pasti) {
        if (q.mistnost !== st.mistnost) continue;
        if (q.druh === 'kamen' && q.stav === 'visi' && Math.random() < dt * 0.9)
          castice.push({ x: q.x + 1 + Math.random() * (q.w - 2), y: q.y + q.h, vx: 0, vy: 10, g: 60, t: 1.2, barvy: ['#8a7a60', '#6a5a46'], vel: 1 });
        if (q.druh === 'plyn' && q.stav === 'klid' && Math.random() < dt * 0.5)
          castice.push({ x: q.x + 2 + Math.random() * 4, y: q.y - 1, vx: (Math.random() - 0.5) * 6, vy: -12, g: 0, t: 0.9, barvy: ['#7ab848', '#5a9838'], vel: 1 });
      }
      if (hlaska) hlaska.t -= dt;
      if (st.konec) { konecCas += dt; if (konecCas > 1.6) konecSveta(); }
    }
    vykresli();
  }

  function udalost(u) {
    if (V.zvuk) V.zvuk.udalost(u);
    if (u.typ === 'smrt') { otres = 0.25; const t = pricinaText(u.pricina); if (t) rekni(t, 3); if (V.PASTI[u.pricina]) zapisDoDeniku(u.pricina); obnovStav(); }
    else if (u.typ === 'past') zapisDoDeniku(u.druh);
    else if (u.typ === 'zabit') {
      pridej(u.x, u.y + 6, 10, { v: 50, vzhuru: 20, t: 0.5, barvy: u.druh === 'netopyr' ? ['#4e3a56', '#3a2a40'] : ['#8a2a20', '#5a1a14', '#4a4a46'] });
      textCastice(u.x, u.y - 3, '+' + u.body);
    }
    else if (u.typ === 'vystrelNepritele') pridej(u.x, u.y, 4, { v: 40, t: 0.12, g: 0, barvy: ['#fff2a0', '#ffb040'] });
    else if (u.typ === 'vrceni') textCastice(u.x, u.y - 4, 'Vrrr!', '#e0a060');
    else if (u.typ === 'probuzeni') textCastice(u.x + 4, u.y + 10, 'píí', '#c8a0e0');
    else if (u.typ === 'vlna') pridej(u.x - 4, u.y, 6, { v: 30, t: 0.3, g: 0, barvy: ['#80f0e0', '#40c0b0'] });
    else if (u.typ === 'mech') { otres = 0.3; pridej(u.x, u.y + 4, 16, { v: 70, vzhuru: 30, t: 0.9, barvy: ['#8a4a24', '#5a3018', '#c08050'], vel: 2 }); rekni('Měch roztržen!'); }
    else if (u.typ === 'odraz') {
      pridej(u.x, u.y, 5, { v: 50, t: 0.25, barvy: ['#fff0a0'] });
      rekni(u.co === 'stit' ? 'Štít! Střílej, až se kapitán napřáhne.' : u.co === 'pancir' ? 'Pancíř. Míř do jádra, až se otevře.' : 'Kulka se od napnuté kůže odrazila. Na měch dynamit.');
    }
    else if (u.typ === 'boss_porazen') {
      otres = 0.6; svetlo = 0.25; textCastice(u.x, u.y - 4, '+' + u.body, '#80e0d0');
      rekni(u.kdo === 'kapitan' ? 'Kapitán se vzdal. Mříž je otevřená.' : u.kdo === 'obr' ? 'Velký automat se zhroutil. Cesta k poslednímu dílu je volná.' : 'Varhany zmlkly. Mříž je otevřená – proplaz se k východu.', 5);
    }
    else if (u.typ === 'napriah') textCastice(u.x, u.y - 3, '!', '#ff6040');
    else if (u.typ === 'natah') textCastice(u.x, u.y - 3, '!', '#ffb030');
    else if (u.typ === 'zasah_bosse') { otres = 0.25; pridej(u.x, u.y + 6, 12, { v: 70, t: 0.5, barvy: ['#fff2a0', '#80e0d0'] }); rekni(u.zbyva > 0 ? 'Zásah! Ještě ' + u.zbyva + '.' : 'Zásah!'); }
    else if (u.typ === 'para') pridej(u.x, u.y, 14, { v: 30, vzhuru: 30, t: 0.8, g: -40, barvy: ['#e8e8e8', '#c8c8c8'], vel: 2 });
    else if (u.typ === 'uder_obra') { otres = Math.max(otres, 0.2); pridej(u.x, u.y - 2, 8, { v: 60, vzhuru: 20, t: 0.4, barvy: ['#8a7a60', '#ffe0a0'] }); }
    else if (u.typ === 'dopad_bomby') pridej(u.x, u.y, 4, { v: 30, t: 0.3, barvy: ['#8a7a60'] });
    else if (u.typ === 'varovani_vitr') rekni('Praporek se rozvlnil – lehni si!', 1.5);
    else if (u.typ === 'omraceni') pridej(u.x, u.y, 5, { v: 25, t: 0.4, g: 0, barvy: ['#fff2a0', '#ffffff'] });
    else if (u.typ === 'prach') pridej(u.x, u.y, 8, { v: 15, t: 0.8, g: 120, barvy: ['#8a7a60', '#6a5a46'] });
    else if (u.typ === 'deska') pridej(u.x, u.y, 3, { v: 20, t: 0.2, g: 0, barvy: ['#a89878'] });
    else if (u.typ === 'buch') { otres = Math.max(otres, 0.15); pridej(u.x, u.y - 1, 8, { v: 50, vzhuru: 20, t: 0.5, barvy: ['#8a7a60', '#5a4a38'] }); }
    else if (u.typ === 'naraz') { otres = Math.max(otres, 0.25); pridej(u.x, u.y - 2, 12, { v: 60, vzhuru: 30, t: 0.6, barvy: ['#8a7a60', '#5a4a38', '#3a2e22'], vel: 2 }); }
    else if (u.typ === 'obnova') castice.length = 0;
    else if (u.typ === 'vystrel') pridej(u.x, u.y, 4, { v: 40, t: 0.12, g: 0, barvy: ['#fff2a0', '#ffb040'] });
    else if (u.typ === 'zasah') pridej(u.x, u.y, 5, { v: 50, t: 0.25, barvy: ['#fff0a0', '#a09070'] });
    else if (u.typ === 'vybuch') {
      otres = 0.45; svetlo = 0.18;
      pridej(u.x, u.y, 40, { v: 140, t: 0.5, g: 60, barvy: ['#fff2a0', '#ffb040', '#e05020', '#5a4a3a'], vel: 2 });
      pridej(u.x, u.y, 18, { v: 40, t: 1.2, g: -20, barvy: ['#4a4038', '#3a3430', '#5a5048'], vel: 2 });
    }
    else if (u.typ === 'sut') pridej(u.x, u.y, 6, { v: 90, vzhuru: 40, t: 0.9, g: 420, barvy: u.co === 'drevo' ? ['#4a3420', '#6a4a2a', '#2a1c10'] : ['#5a4a38', '#7d6a4f', '#2e261d'], vel: 2 });
    else if (u.typ === 'sebrano') {
      const T2 = { naboje: '+6 nábojů', dynamit: '+3 dynamit', mince: '+100', artefakt: '+500' };
      textCastice(u.x, u.y - 2, T2[u.druh] || '', u.druh === 'artefakt' ? '#80e0d0' : '#ffe080');
    }
    else if (u.typ === 'paka') { pridej(u.x, u.y, 4, { v: 30, t: 0.3, barvy: ['#c0c0c0'] }); rekni('Někde zarachotila mříž.'); }
    else if (u.typ === 'naprazdno') rekni(u.co === 'naboje' ? 'Cvak. Došly náboje.' : 'Dynamit došel.');
    else if (u.typ === 'cil' || u.typ === 'prohra') obnovStav();
  }

  // ---------- ovládání ----------
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (cekaNaKlavesu) {      // přemapování: další stisk = nová klávesa akce (Esc = zrušit)
      e.preventDefault(); e.stopPropagation();
      if (e.code !== 'Escape') {
        for (const a of Object.keys(VYCHOZI_KLAVESY)) {   // klávesa patří jen jedné akci
          const kody = (nastaveni.klavesy[a] || VYCHOZI_KLAVESY[a]).filter(k => k !== e.code);
          if (a !== cekaNaKlavesu && kody.length !== (nastaveni.klavesy[a] || VYCHOZI_KLAVESY[a]).length) nastaveni.klavesy[a] = kody;
        }
        nastaveni.klavesy[cekaNaKlavesu] = [e.code];
        ulozNastaveni(); sestavKlavesy();
      }
      cekaNaKlavesu = null; vyplnNastaveni();
      return;
    }
    if (document.querySelector('.nabidka:not([hidden])') && e.code !== 'Escape') return;
    const k = KLAVESY[e.code];
    if (k) { vstup[k] = true; e.preventDefault(); }
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter', potvrd = enter || e.code === 'Space';
    gesto();
    if (e.code === 'KeyM') { prepniZvuk(); return; }
    if (e.code === 'KeyN') { prepniHudbu(); return; }
    if (faze === 'titul') { if (potvrd) { e.preventDefault(); naMapu(); } return; }
    if (faze === 'mapa') {
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ArrowDown' || e.code === 'KeyS') mapaVyber = Math.min(VYPRAVA.length - 1, mapaVyber + 1);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowUp' || e.code === 'KeyW') mapaVyber = Math.max(0, mapaVyber - 1);
      else if (potvrd) { e.preventDefault(); vyraz(mapaVyber); vstup.skok = true; }
      else if (e.code === 'Escape') { faze = 'titul'; obnovStav(); }
      return;
    }
    if (faze === 'souhrn' || faze === 'konec') { if (potvrd) { e.preventDefault(); naMapu(); } return; }
    if (faze === 'zaver') { if (potvrd && zaverCas > 2) { e.preventDefault(); faze = 'mapa'; obnovStav(); } return; }
    if (faze !== 'hra') return;
    if (e.code === 'KeyP' || e.code === 'Escape') { prepniPauzu(); e.preventDefault(); }
    if (e.code === 'KeyR' && !pauza) V.znovuObrazovka(st);
  });
  addEventListener('keyup', e => { const k = KLAVESY[e.code]; if (k) vstup[k] = false; });
  addEventListener('blur', () => { for (const k in vstup) vstup[k] = false; });
  // ---------- gamepad (standardní rozložení) a dotyková tlačítka ----------
  const vstupPad = {}, vstupDotyk = {};
  let padPred = {};
  function ctiGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && [...pads].find(x => x && x.connected);
    for (const k in vstupPad) vstupPad[k] = false;
    if (!p) return;
    const b = i => !!(p.buttons[i] && p.buttons[i].pressed), ax = i => p.axes[i] || 0;
    Object.assign(vstupPad, {
      vlevo: ax(0) < -0.4 || b(14), vpravo: ax(0) > 0.4 || b(15), nahoru: ax(1) < -0.5 || b(12), dolu: ax(1) > 0.5 || b(13),
      skok: b(0), strelba: b(2), dynamit: b(3), hul: b(1),
    });
    // hrany pro obrazovky a pauzu
    const ted = { a: b(0), start: b(9), vlevo: vstupPad.vlevo, vpravo: vstupPad.vpravo, zpet: b(8) };
    const nove = k => ted[k] && !padPred[k];
    if (nove('a') || nove('start') || nove('vlevo') || nove('vpravo')) gesto();
    if (faze === 'titul' && (nove('a') || nove('start'))) naMapu();
    else if (faze === 'mapa') {
      if (nove('vpravo')) mapaVyber = Math.min(VYPRAVA.length - 1, mapaVyber + 1);
      if (nove('vlevo')) mapaVyber = Math.max(0, mapaVyber - 1);
      if (nove('a') || nove('start')) vyraz(mapaVyber);
      if (nove('zpet')) { faze = 'titul'; obnovStav(); }
    } else if ((faze === 'souhrn' || faze === 'konec') && (nove('a') || nove('start'))) naMapu();
    else if (faze === 'hra' && nove('start')) prepniPauzu();
    padPred = ted;
  }
  function nastavDotyk() {
    const el = $('dotyk'); if (!el) return;
    const hrubyUkazatel = matchMedia && matchMedia('(pointer: coarse)').matches;
    el.hidden = !(nastaveni.dotyk === 'ano' || (nastaveni.dotyk === 'auto' && hrubyUkazatel));
  }
  document.querySelectorAll('#dotyk [data-akce]').forEach(b => {
    const a = b.dataset.akce;
    const dolu = e => { e.preventDefault(); gesto(); vstupDotyk[a] = true; b.classList.add('drzi'); try { b.setPointerCapture(e.pointerId); } catch (x) { /* nevadí */ } };
    const nahoru = e => { e.preventDefault(); vstupDotyk[a] = false; b.classList.remove('drzi'); };
    b.addEventListener('pointerdown', dolu);
    b.addEventListener('pointerup', nahoru); b.addEventListener('pointercancel', nahoru); b.addEventListener('lostpointercapture', nahoru);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  // nabídka Nastavení: režim, zpomalení, dotyk, klávesy
  function vyplnNastaveni() {
    document.querySelectorAll('[data-prikaz=rezim]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hodnota === nastaveni.rezim ? 'true' : 'false'));
    document.querySelectorAll('[data-prikaz=dotykRezim]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hodnota === nastaveni.dotyk ? 'true' : 'false'));
    const z = $('btnZpomaleni'); if (z) z.setAttribute('aria-pressed', nastaveni.zpomaleni ? 'true' : 'false');
    const el = $('klavesy'); if (!el) return;
    el.innerHTML = '';
    for (const a of Object.keys(VYCHOZI_KLAVESY)) {
      const b = document.createElement('button');
      b.className = 'tl'; b.dataset.prikaz = 'klavesa'; b.dataset.akce = a;
      const kody = nastaveni.klavesy[a] || VYCHOZI_KLAVESY[a];
      b.innerHTML = '<span class="akce"></span><kbd></kbd>';
      b.querySelector('.akce').textContent = NAZVY_AKCI[a];
      b.querySelector('kbd').textContent = cekaNaKlavesu === a ? 'stiskni klávesu…' : (kody.length ? kody.map(nazevKlavesy).join(' / ') : '—');
      el.appendChild(b);
    }
  }

  // první gesto uživatele odemkne zvuk (prohlížeče jinak WebAudio nepustí)
  function gesto() { if (V.zvuk) V.zvuk.priprav(); if (V.hudba) V.hudba.obnov(); }
  cv.addEventListener('pointerdown', e => {
    gesto();
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    if (faze === 'titul') naMapu();
    else if (faze === 'mapa') {
      const i = VYPRAVA.findIndex(v => Math.hypot(v.x - x, v.y - y) < 12);
      if (i >= 0) { if (i === mapaVyber) vyraz(i); else mapaVyber = i; }
      else if (y > 150) vyraz(mapaVyber);
    }
    else if (faze === 'souhrn' || faze === 'konec') naMapu();
    else if (faze === 'zaver' && zaverCas > 2) { faze = 'mapa'; obnovStav(); }
  });
  function prepniZvuk() { if (V.zvuk) V.zvuk.prepni(); obnovStav(); }
  function prepniHudbu() { if (V.hudba) V.hudba.prepni(); obnovStav(); }

  function prepniPauzu() { if (faze !== 'hra' || st.konec) return; pauza = !pauza; obnovStav(); }

  // ---------- lišta a nabídky (vzor prompty.html) ----------
  const $ = id => document.getElementById(id);
  function obnovStav() {
    const b = $('btnPauza'); if (b) { b.setAttribute('aria-pressed', pauza ? 'true' : 'false'); b.disabled = faze !== 'hra' || !!(st && st.konec); }
    const z = $('stavHry'); if (z) z.textContent = faze === 'hra' && st ? `❤ ${Math.max(0, st.zivoty)} · smrtí ${st.umrti}` : '';
    const bz = $('btnZvuk'); if (bz && V.zvuk) { bz.setAttribute('aria-pressed', V.zvuk.zapnuto ? 'true' : 'false'); bz.firstChild.textContent = V.zvuk.zapnuto ? '🔊' : '🔇'; }
    const bh = $('btnHudba'); if (bh && V.hudba) bh.setAttribute('aria-pressed', V.hudba.zapnuto ? 'true' : 'false');
  }
  let pauzaNabidkou = false;     // pauzu zapnula otevřená nabídka → po zavření se hra sama rozběhne
  function zavriNabidky() {
    if (cekaNaKlavesu) { cekaNaKlavesu = null; }
    if (pauzaNabidkou) { pauzaNabidkou = false; pauza = false; obnovStav(); }
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const n = $(b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky();
    if (bylo) return;
    if (n.id === 'nabDenik') vyplnDenik();
    if (n.id === 'nabNastaveni') vyplnNastaveni();
    if (n.id === 'nabHra') vyplnSvety();
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
    if (faze === 'hra' && !pauza && !st.konec) { pauza = true; pauzaNabidkou = true; obnovStav(); }
  }));
  function vyplnSvety() {
    const el = $('svety'); if (!el) return;
    el.innerHTML = '';
    V.SVETY.forEach((s2, i) => {
      const b = document.createElement('button');
      b.className = 'tl prep'; b.dataset.prikaz = 'svet'; b.dataset.svet = i;
      b.setAttribute('aria-pressed', i === svetIdx ? 'true' : 'false');
      b.textContent = s2.nazev;
      el.appendChild(b);
    });
  }
  const PRIKAZY = {
    svet: b => { gesto(); novaHra(+b.dataset.svet); },
    nova: () => { gesto(); naMapu(); },
    zvuk: () => { gesto(); prepniZvuk(); },
    rezim: b => { nastaveni.rezim = b.dataset.hodnota; ulozNastaveni(); vyplnNastaveni(); rekni(nastaveni.rezim === 'klasika' ? 'Klasika: 3 životy, kontrolní bod jen na začátku patra. Platí od dalšího vstupu do světa.' : 'Přátelský režim: kontrolní bod v každé obrazovce.', 4); },
    zpomaleni: () => { nastaveni.zpomaleni = !nastaveni.zpomaleni; ulozNastaveni(); vyplnNastaveni(); },
    dotykRezim: b => { nastaveni.dotyk = b.dataset.hodnota; ulozNastaveni(); vyplnNastaveni(); nastavDotyk(); },
    klavesa: b => { cekaNaKlavesu = b.dataset.akce; vyplnNastaveni(); },
    klavesyVychozi: () => { nastaveni.klavesy = {}; ulozNastaveni(); sestavKlavesy(); vyplnNastaveni(); },
    hudba: () => { gesto(); prepniHudbu(); },
    pauza: () => prepniPauzu(),
    znovu: () => { if (faze === 'hra') { V.znovuObrazovka(st); pauza = false; obnovStav(); } },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) {
      e.stopPropagation();
      if (!b.closest('#nabNastaveni')) zavriNabidky();   // nastavení zůstává otevřené (vidět změnu, čekat na klávesu)
      PRIKAZY[b.dataset.prikaz](b); b.blur(); return;
    }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', () => { zavriNabidky(); prizpusob(); });

  // ---------- měřítko: plátno vyplní místo, rozlišení podle velikosti a DPI ----------
  function prizpusob() {
    const obal = $('hra');
    const sw = obal.clientWidth - 8, sh = obal.clientHeight - 8;
    const s = Math.max(0.5, Math.min(sw / W, sh / H));
    cv.style.width = Math.round(W * s) + 'px';
    cv.style.height = Math.round(H * s) + 'px';
    const k = Math.max(2, Math.min(6, Math.ceil(s * (devicePixelRatio || 1))));
    if (k !== K) { K = k; cv.width = W * K; cv.height = H * K; pozadiKlic = null; }
  }

  if (V.GRAFIKA) V.GRAFIKA.poNacteni(() => { pozadiKlic = null; });
  V.ui = { start() { prizpusob(); nastavDotyk(); obnovStav(); requestAnimationFrame(smycka); }, stav: () => st, novaHra, vstup, meritko: () => K,
    faze: () => faze, souhrn: () => souhrn, postup: () => postup, mapaVyber: () => mapaVyber, nastaveni: () => nastaveni, vstupDotyk, vstupPad };
})(VRANA);
