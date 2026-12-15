/* QR generátor – rozhraní (obsah/qr_generator.html). Jádro: qr_generator/jadro.js (window.QRGen). */
(function () {
  'use strict';
  const G = window.QRGen;
  const $ = id => document.getElementById(id);
  const T = (s, p) => (window.I18N ? I18N.t(s, p) : String(s).replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? p[k] : '')));
  const cislo = (x, des) => (window.I18N ? I18N.cislo(x, { maximumFractionDigits: des == null ? 1 : des }) : String(+x.toFixed(des == null ? 1 : des)));
  const info = (t) => (window.Dialog ? Dialog.info(t) : console.log(t));
  const chyba = (t) => (window.Dialog ? Dialog.chyba(t) : console.warn(t));

  const KLIC = 'webapp_qrgen_nastaveni', KLIC_LOGO = 'webapp_qrgen_logo', KLIC_HIST = 'webapp_qrgen_historie', KLIC_CTENI = 'webapp_qrgen_cteni';

  // ---------- typy obsahu a jejich pole ----------
  const TYPY = [
    { id: 'url', ikona: '🔗', nazev: 'Odkaz' },
    { id: 'text', ikona: '📝', nazev: 'Text' },
    { id: 'wifi', ikona: '📶', nazev: 'Wi-Fi' },
    { id: 'vcard', ikona: '👤', nazev: 'Kontakt' },
    { id: 'email', ikona: '✉️', nazev: 'E-mail' },
    { id: 'sms', ikona: '💬', nazev: 'SMS' },
    { id: 'tel', ikona: '📞', nazev: 'Telefon' },
    { id: 'geo', ikona: '📍', nazev: 'Poloha' },
    { id: 'udalost', ikona: '📅', nazev: 'Událost' },
    { id: 'platba', ikona: '💳', nazev: 'Platba', odkaz: 'qr_platba.html' },
  ];
  const POLE = {
    url: [{ k: 'url', l: 'Webová adresa', typ: 'url', ph: 'https://priklad.cz' }],
    text: [{ k: 'text', l: 'Text', typ: 'area', ph: 'Libovolný text…', radky: 5 }],
    wifi: [
      { k: 'ssid', l: 'Název sítě (SSID)' },
      { k: 'heslo', l: 'Heslo', typ: 'heslo' },
      [{ k: 'sifrovani', l: 'Zabezpečení', typ: 'select', moznosti: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP (zastaralé)'], ['nopass', 'Bez hesla']] },
        { k: 'skryta', l: 'Skrytá síť', typ: 'check' }],
    ],
    vcard: [
      [{ k: 'jmeno', l: 'Jméno' }, { k: 'prijmeni', l: 'Příjmení' }],
      [{ k: 'titul', l: 'Titul' }, { k: 'funkce', l: 'Funkce' }],
      { k: 'firma', l: 'Firma / organizace' },
      [{ k: 'mobil', l: 'Mobil', typ: 'tel' }, { k: 'telefon', l: 'Telefon do práce', typ: 'tel' }],
      [{ k: 'email', l: 'E-mail', typ: 'email' }, { k: 'web', l: 'Web', typ: 'url' }],
      { k: 'ulice', l: 'Ulice a číslo' },
      [{ k: 'mesto', l: 'Město' }, { k: 'psc', l: 'PSČ' }],
      { k: 'zeme', l: 'Země' },
      { k: 'poznamka', l: 'Poznámka', typ: 'area', radky: 2 },
    ],
    email: [{ k: 'adresa', l: 'Komu (e-mail)', typ: 'email' }, { k: 'predmet', l: 'Předmět' }, { k: 'zprava', l: 'Text zprávy', typ: 'area', radky: 3 }],
    sms: [{ k: 'cislo', l: 'Telefonní číslo', typ: 'tel', ph: '+420 …' }, { k: 'zprava', l: 'Text zprávy', typ: 'area', radky: 3 }],
    tel: [{ k: 'cislo', l: 'Telefonní číslo', typ: 'tel', ph: '+420 …' }],
    geo: [
      [{ k: 'lat', l: 'Zeměpisná šířka', ph: '50.0875' }, { k: 'lon', l: 'Zeměpisná délka', ph: '14.4214' }],
      { k: 'nazev', l: 'Název místa (jen pro geo:)' },
      { k: 'format', l: 'Formát', typ: 'select', moznosti: [['geo', 'geo: (mapová aplikace v telefonu)'], ['mapy', 'odkaz na Mapy.com'], ['google', 'odkaz na Google Maps']] },
      { k: '_poloha', l: '📍 Moje současná poloha', typ: 'tlacitko' },
    ],
    udalost: [
      { k: 'nazev', l: 'Název události' },
      { k: 'celodenni', l: 'Celodenní', typ: 'check' },
      [{ k: 'odDatum', l: 'Začátek – datum', typ: 'date' }, { k: 'odCas', l: 'čas', typ: 'time', cas: true }],
      [{ k: 'doDatum', l: 'Konec – datum', typ: 'date' }, { k: 'doCas', l: 'čas', typ: 'time', cas: true }],
      { k: 'misto', l: 'Místo' },
      { k: 'popis', l: 'Popis', typ: 'area', radky: 2 },
    ],
  };
  const dnes = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const VYCHOZI_DATA = () => ({
    url: { url: 'https://example.cz' }, text: { text: '' },
    wifi: { ssid: '', heslo: '', sifrovani: 'WPA', skryta: false },
    vcard: {}, email: { adresa: '', predmet: '', zprava: '' }, sms: { cislo: '', zprava: '' }, tel: { cislo: '' },
    geo: { lat: '', lon: '', nazev: '', format: 'geo' },
    udalost: { nazev: '', celodenni: false, odDatum: dnes(), odCas: '18:00', doDatum: '', doCas: '20:00', misto: '', popis: '' },
  });
  const VZHLED = {
    ec: 'M', verzeMin: 0, ticha: 4, ukazTichou: true,
    moduly: 'ctverec', oka: 'ctverec', barva: '#000000', barvaOka: '#000000', pozadi: '#ffffff', pruhledne: false,
    nadpis: '', popisekRezim: 'shrnuti', popisekText: '', hesloVPopisku: true, velPopisek: 8, maxRadku: 4,
    pismo: 'sans', tucny: false, barvaTextu: '#000000', ramecek: 'zadny',
    logoPodil: 0.22, logoPodklad: true, logoUvolnit: true,
  };
  const VYCHOZI = () => Object.assign({
    typ: 'url', data: VYCHOZI_DATA(), rezim: 'tvorba',
    vystup: 'px', px: 600, mm: 30, dpi: 300, nazevSouboru: '',
    davka: { text: '', popisek: 'sloupec', mm: 30, mezera: 6, papir: 'a4', okraj: 10, znacky: true },
    skenovatDal: false,
  }, JSON.parse(JSON.stringify(VZHLED)));

  let S = VYCHOZI();
  try {
    const ul = JSON.parse(localStorage.getItem(KLIC) || 'null');
    if (ul && typeof ul === 'object') {
      const d = VYCHOZI_DATA();
      Object.keys(d).forEach(k => Object.assign(d[k], (ul.data || {})[k] || {}));
      S = Object.assign(VYCHOZI(), ul, { data: d, davka: Object.assign(VYCHOZI().davka, ul.davka || {}) });
    }
  } catch { /* poškozené nastavení – výchozí */ }
  let logoObr = null, logoUrl = '';
  try { logoUrl = localStorage.getItem(KLIC_LOGO) || ''; } catch { /* nic */ }

  let casUlozeni = 0;
  function uloz() {
    clearTimeout(casUlozeni);
    casUlozeni = setTimeout(() => { try { localStorage.setItem(KLIC, JSON.stringify(S)); } catch { /* plné úložiště */ } }, 300);
  }

  const PISMA = {
    sans: 'Arial, Helvetica, sans-serif', serif: 'Georgia, "Times New Roman", serif',
    mono: 'Consolas, "DejaVu Sans Mono", monospace', rounded: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
  };

  // ---------- obsah ----------
  const aktualniData = () => S.data[S.typ] || (S.data[S.typ] = {});
  function obsah() {
    try { return G.sestav(S.typ, aktualniData()); } catch { return ''; }
  }

  function vykresliTypy() {
    const box = $('typy');
    box.innerHTML = '';
    TYPY.forEach(t => {
      const el = document.createElement(t.odkaz ? 'a' : 'button');
      el.className = 'typ';
      if (t.odkaz) { el.href = t.odkaz; el.title = T('Platební QR kód má vlastní stránku'); }
      else { el.type = 'button'; el.setAttribute('aria-pressed', String(S.typ === t.id)); el.onclick = () => { S.typ = t.id; vykresliTypy(); vykresliFormular(); obnov(); }; }
      el.innerHTML = '<b aria-hidden="true">' + t.ikona + '</b><span></span>';
      el.querySelector('span').textContent = t.nazev;
      box.appendChild(el);
    });
  }

  function prvekPole(p, d) {
    const obal = document.createElement('label');
    obal.className = p.typ === 'check' ? 'zaskrt' : 'pole';
    const popis = document.createElement('span');
    popis.textContent = p.l;
    let vstup;
    if (p.typ === 'tlacitko') {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tl'; b.textContent = p.l; b.style.alignSelf = 'flex-start';
      b.onclick = mojePoloha;
      return b;
    }
    if (p.typ === 'area') { vstup = document.createElement('textarea'); vstup.rows = p.radky || 3; }
    else if (p.typ === 'select') {
      vstup = document.createElement('select');
      p.moznosti.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; vstup.appendChild(o); });
    } else {
      vstup = document.createElement('input');
      vstup.type = p.typ === 'check' ? 'checkbox' : p.typ === 'heslo' ? 'text' : (p.typ || 'text');
    }
    vstup.id = 'f_' + p.k;
    vstup.dataset.i18n = 'ne';
    if (p.ph) vstup.placeholder = p.ph;
    if (p.typ === 'check') vstup.checked = !!d[p.k];
    else vstup.value = d[p.k] == null ? '' : d[p.k];
    if (p.typ === 'heslo') { vstup.spellcheck = false; vstup.autocapitalize = 'off'; }
    vstup.addEventListener(p.typ === 'check' || p.typ === 'select' ? 'change' : 'input', () => {
      d[p.k] = p.typ === 'check' ? vstup.checked : vstup.value;
      if (S.typ === 'udalost' && p.k === 'celodenni') vykresliFormular();
      obnov();
    });
    if (p.typ === 'check') { obal.appendChild(vstup); obal.appendChild(popis); }
    else if (p.typ === 'heslo') {
      obal.appendChild(popis);
      const radek = document.createElement('div'); radek.className = 'heslo-obal';
      radek.appendChild(vstup);
      const gen = document.createElement('button');
      gen.type = 'button'; gen.className = 'tl'; gen.textContent = '🎲'; gen.title = T('Vygenerovat silné heslo');
      gen.onclick = () => { vstup.value = d[p.k] = nahodneHeslo(); obnov(); };
      radek.appendChild(gen);
      obal.appendChild(radek);
    } else { obal.appendChild(popis); obal.appendChild(vstup); }
    if (p.cas && d.celodenni) obal.hidden = true;
    return obal;
  }
  function vykresliFormular() {
    const f = $('formular');
    f.innerHTML = '';
    const d = aktualniData();
    (POLE[S.typ] || []).forEach(p => {
      if (Array.isArray(p)) {
        const r = document.createElement('div'); r.className = 'radek';
        p.forEach(q => r.appendChild(prvekPole(q, d)));
        f.appendChild(r);
      } else f.appendChild(prvekPole(p, d));
    });
  }
  function nahodneHeslo() {
    const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const b = new Uint32Array(14); crypto.getRandomValues(b);
    return [...b].map(x => abc[x % abc.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
  }
  function mojePoloha() {
    if (!navigator.geolocation) return chyba(T('Prohlížeč neumí zjistit polohu.'));
    navigator.geolocation.getCurrentPosition(p => {
      const d = S.data.geo;
      d.lat = p.coords.latitude.toFixed(6); d.lon = p.coords.longitude.toFixed(6);
      vykresliFormular(); obnov();
    }, e => chyba(T('Polohu se nepodařilo zjistit: {zprava}', { zprava: e.message })), { enableHighAccuracy: true, timeout: 15000 });
  }

  // ---------- štítek: matice + cesty + rozvrh ----------
  const merPlatno = document.createElement('canvas').getContext('2d');
  function meric(tucny) {
    merPlatno.font = (tucny ? 'bold ' : '') + '100px ' + PISMA[S.pismo];
    const cache = new Map();
    return vel => t => {
      let w = cache.get(t);
      if (w === undefined) { w = merPlatno.measureText(t).width / 100; cache.set(t, w); }
      return w * vel;
    };
  }
  function textPopisku(text, prepis) {
    if (prepis != null) return prepis;
    if (S.popisekRezim === 'obsah') return text;
    if (S.popisekRezim === 'shrnuti') return G.shrnuti(text, { heslo: S.hesloVPopisku, t: x => T(x) });
    if (S.popisekRezim === 'vlastni') return S.popisekText;
    return '';
  }
  // volby.popisek = přepis textu popisku (dávka), volby.nadpis = přepis nadpisu
  function stitek(text, volby) {
    volby = volby || {};
    const m = G.matice(text, { ec: S.ec, verzeMin: S.verzeMin });
    const logo = logoObr && logoUrl ? G.plochaLoga(m.n, S.logoPodil, 0) : null;
    const c = G.cesty(m, { moduly: S.moduly, oka: S.oka, uvolnit: logo && S.logoUvolnit, plocha: logo });
    const q = S.ticha;
    const sirkaTextu = m.n + 2 * Math.min(q, 4);
    const vel = Math.max(1, m.n * S.velPopisek / 100);
    const tP = textPopisku(text, volby.popisek);
    const tN = volby.nadpis != null ? volby.nadpis : S.nadpis;
    const radkyP = tP ? G.zalom(tP, sirkaTextu, meric(S.tucny)(vel), Math.max(1, S.maxRadku | 0)) : [];
    const radkyN = tN && tN.trim() ? G.zalom(tN.trim(), sirkaTextu, meric(true)(vel * 1.3), 2) : [];
    const r = G.rozvrh({
      n: m.n, ticha: q,
      nadpis: radkyN.length ? { radky: radkyN, vel: vel * 1.3 } : null,
      popisek: radkyP.length ? { radky: radkyP, vel } : null,
      ramecek: { typ: S.ramecek, sila: Math.max(0.35, m.n * 0.018), odsazeni: 0.4 },
    });
    return { text, m, c, r, logo, zkraceno: !!radkyP.zkraceno };
  }

  // kreslení štítku na plátno, k = pixelů na modul
  function kresli(ctx, st, k, volby) {
    volby = volby || {};
    const r = st.r;
    const W = Math.round(r.sirka * k), H = Math.round(r.vyska * k);
    ctx.canvas.width = W; ctx.canvas.height = H;
    ctx.clearRect(0, 0, W, H);
    const zaobleni = r.ramecek && r.ramecek.r ? (r.ramecek.r + r.ramecek.sila / 2) * k : 0;
    const pruhl = S.pruhledne && !volby.bilePozadi;
    if (!pruhl || volby.bilePozadi) {
      ctx.fillStyle = volby.bilePozadi && S.pruhledne ? '#ffffff' : S.pozadi;
      ctx.beginPath();
      if (zaobleni && ctx.roundRect) ctx.roundRect(0, 0, W, H, zaobleni); else ctx.rect(0, 0, W, H);
      ctx.fill();
    }
    ctx.save();
    ctx.scale(k, k);
    if (r.ramecek) {
      const f = r.ramecek;
      ctx.strokeStyle = S.barvaTextu; ctx.lineWidth = f.sila;
      ctx.beginPath();
      if (f.r && ctx.roundRect) ctx.roundRect(f.x, f.y, f.w, f.h, f.r); else ctx.rect(f.x, f.y, f.w, f.h);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(r.kod.x, r.kod.y);
    ctx.fillStyle = S.barva;
    if (st.c.moduly) ctx.fill(new Path2D(st.c.moduly));
    ctx.fillStyle = S.barvaOka;
    ctx.fill(new Path2D(st.c.oka));
    ctx.fill(new Path2D(st.c.stredy));
    if (st.logo && logoObr) {
      const p = st.logo;
      if (S.logoPodklad) {
        ctx.fillStyle = S.pruhledne ? '#ffffff' : S.pozadi;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(p.x, p.y, p.w, p.h, p.w * 0.12); else ctx.rect(p.x, p.y, p.w, p.h);
        ctx.fill();
      }
      const ins = S.logoPodklad ? p.w * 0.08 : 0, w = p.w - 2 * ins, h = p.h - 2 * ins;
      const sk = Math.min(w / logoObr.naturalWidth, h / logoObr.naturalHeight);
      const lw = logoObr.naturalWidth * sk, lh = logoObr.naturalHeight * sk;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(logoObr, p.x + ins + (w - lw) / 2, p.y + ins + (h - lh) / 2, lw, lh);
    }
    ctx.restore();
    ctx.fillStyle = S.barvaTextu;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const pismo = PISMA[S.pismo];
    r.nadpis.forEach(t => { ctx.font = 'bold ' + r.velNadpis + 'px ' + pismo; ctx.fillText(t.text, t.x, t.y); });
    r.popisek.forEach(t => { ctx.font = (S.tucny ? 'bold ' : '') + r.velPopisek + 'px ' + pismo; ctx.fillText(t.text, t.x, t.y); });
    if (volby.tichaZona) {
      // jen v náhledu: hranice tiché zóny čárkovaně + šrafování, nikdy do exportu
      const z = r.ticha, kd = r.kod;
      ctx.save();
      ctx.fillStyle = 'rgba(56,132,255,0.10)';
      ctx.beginPath();
      ctx.rect(z.x, z.y, z.w, z.h);
      ctx.rect(kd.x + kd.w, kd.y, -kd.w, kd.w);
      ctx.fill('evenodd');
      ctx.setLineDash([0.6, 0.45]);
      ctx.lineWidth = Math.max(0.12, 1.5 / k);
      ctx.strokeStyle = 'rgba(30,110,255,0.9)';
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      if (S.ticha >= 2) {
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(30,110,255,0.95)';
        ctx.font = Math.min(1.1, S.ticha * 0.45) + 'px Arial, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(T('tichá zóna {n} mod.', { n: S.ticha }), z.x + 0.4, z.y + Math.min(S.ticha, 3) / 2);
      }
      ctx.restore();
    }
    ctx.restore();
    return { W, H };
  }

  // rozměry výstupu (celé pixely na modul = ostré hrany)
  function rozmery(st, rezim) {
    const n = st.m.n, r = st.r;
    if ((rezim || S.vystup) === 'mm') {
      const mm = Math.max(1, +S.mm || 30), dpi = +S.dpi || 300;
      const k = Math.max(1, Math.ceil(mm / 25.4 * dpi / n));
      const dpiSkut = k * n / (mm / 25.4);
      return { k, W: Math.round(r.sirka * k), H: Math.round(r.vyska * k), dpi: dpiSkut, mmKod: mm, mmW: mm * r.sirka / n, mmH: mm * r.vyska / n };
    }
    const k = Math.max(1, Math.round((+S.px || 600) / r.sirka));
    return { k, W: Math.round(r.sirka * k), H: Math.round(r.vyska * k), dpi: 0 };
  }

  // ---------- obnova náhledu ----------
  let aktualni = null, casOvereni = 0;
  function obnov() {
    uloz();
    const text = obsah();
    const chyby = G.zkontroluj(S.typ, aktualniData());
    $('chybyVstupu').innerHTML = '';
    chyby.forEach(ch => { const d = document.createElement('div'); d.textContent = '⚠ ' + ch; $('chybyVstupu').appendChild(d); });
    $('surovy').textContent = text || '—';
    $('delkaDat').textContent = text ? '(' + T('{n} B', { n: G.utf8(text).length }) + ')' : '';
    $('shrnObsah').textContent = (TYPY.find(t => t.id === S.typ) || {}).nazev || '';
    ovladaceNaStav();
    const cv = $('nahled'), ctx = cv.getContext('2d');
    aktualni = null;
    const varovani = [];
    if (!text) {
      cv.width = 10; cv.height = 10; ctx.clearRect(0, 0, 10, 10);
      $('info').innerHTML = '';
      nastavOvereni('ceka', T('Zadejte obsah kódu'));
      vypisVarovani([]);
      return;
    }
    let st;
    try { st = stitek(text); }
    catch (e) {
      cv.width = 10; cv.height = 10; ctx.clearRect(0, 0, 10, 10);
      $('info').innerHTML = '';
      if (e.kod === 'kapacita') {
        nastavOvereni('spatne', T('Obsah se do QR kódu nevejde'));
        vypisVarovani([{ t: T('Obsah má {b} B, ale QR kód s korekcí {ec} pojme nejvýš {max} B. Zkraťte text nebo snižte korekci.', { b: G.utf8(text).length, ec: S.ec, max: G.maxBajtu(40, S.ec) }), v: 'vazne' }]);
      } else nastavOvereni('spatne', e.message || String(e));
      return;
    }
    aktualni = st;
    const sirkaObal = Math.max(160, Math.min(520, ($('obalNahledu').parentElement.clientWidth || 520) - 60));
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(2, Math.ceil(sirkaObal * dpr / st.r.sirka));
    kresli(ctx, st, k, { tichaZona: S.ukazTichou });
    cv.style.width = Math.round(st.r.sirka * k / dpr) + 'px';
    cv.style.maxWidth = sirkaObal + 'px';
    $('obalNahledu').classList.toggle('pruhledne', S.pruhledne);
    vypisInfo(st);
    // varování
    const m = st.m;
    if (S.ticha < G.TICHA_NORMA)
      varovani.push({ t: T('Tichá zóna má jen {n} mod. Norma vyžaduje aspoň 4 – kód u okraje tmavé plochy, textu nebo obrázku nemusí jít přečíst.', { n: S.ticha }), v: S.ticha < 2 ? 'vazne' : '' });
    const kon = G.kontrast(S.barva, S.pruhledne ? '#ffffff' : S.pozadi);
    const konOko = G.kontrast(S.barvaOka, S.pruhledne ? '#ffffff' : S.pozadi);
    if (Math.min(kon, konOko) < 4) varovani.push({ t: T('Nízký kontrast barev ({k} : 1). Pro spolehlivé čtení volte aspoň 4 : 1, ideálně tmavý kód na bílém.', { k: cislo(Math.min(kon, konOko)) }), v: Math.min(kon, konOko) < 2.2 ? 'vazne' : '' });
    if (!S.pruhledne && G.jas(S.barva) > G.jas(S.pozadi))
      varovani.push({ t: T('Světlý kód na tmavém pozadí (inverzní) – některé čtečky ho nepřečtou.') });
    if (S.pruhledne) varovani.push({ t: T('Průhledné pozadí: kód pokládejte jen na světlý jednolitý podklad a nechte kolem něj volnou tichou zónu.'), v: 'tip' });
    if (st.logo) {
      const z = G.podilZakryti(m, st.logo), mez = G.BEZPECNE_ZAKRYTI[S.ec];
      if (z > mez) varovani.push({ t: T('Logo zakrývá asi {z} % dat, korekce {ec} snese bezpečně jen {m} %. Zvyšte korekci na H nebo logo zmenšete.', { z: Math.round(z * 100), ec: S.ec, m: Math.round(mez * 100) }), v: 'vazne' });
      else if (S.ec !== 'H') varovani.push({ t: T('S logem doporučujeme korekci H.'), v: 'tip' });
    }
    if (st.zkraceno) varovani.push({ t: T('Popisek je zkrácený na {n} ř. – zvětšete počet řádků nebo zmenšete písmo.', { n: S.maxRadku }) });
    if (S.vystup === 'mm') {
      const modul = S.mm / m.n;
      if (modul < 0.25) varovani.push({ t: T('Modul má při tisku jen {m} mm – slije se. Zvětšete kód nebo zkraťte obsah.', { m: cislo(modul, 2) }), v: 'vazne' });
      else if (modul < 0.4) varovani.push({ t: T('Modul má {m} mm – na kancelářské tiskárně ještě projde, na hrubší povrch (textil, dřevo) raději zvětšit.', { m: cislo(modul, 2) }) });
    }
    if (m.verze >= 15) varovani.push({ t: T('Kód je hustý (verze {v}). Zkrácený odkaz nebo méně textu dá větší a spolehlivější moduly.', { v: m.verze }), v: 'tip' });
    if (S.typ === 'url' && /^http:\/\//i.test(text)) varovani.push({ t: T('Odkaz používá nešifrované http – telefon může varovat. Je-li to možné, použijte https.'), v: 'tip' });
    vypisVarovani(varovani);
    clearTimeout(casOvereni);
    nastavOvereni('ceka', T('Ověřuji čitelnost…'));
    casOvereni = setTimeout(() => over(st), 250);
  }

  function vypisInfo(st) {
    const m = st.m, rz = rozmery(st);
    const pod = m.bity / m.kapacita;
    const REZ = { Numeric: T('číslice'), Alphanumeric: T('alfanumerický'), Byte: T('bajty (UTF-8)') };
    const radky = [
      [T('Verze'), T('{v} ({n} × {n} modulů)', { v: m.verze, n: m.n })],
      [T('Korekce chyb'), m.ec + ' – ' + G.UROVNE[m.ec] + ' %'],
      [T('Kódování'), REZ[m.rezim] + ', ' + T('{b} B', { b: m.bajty })],
      [T('Zaplnění'), '<span>' + Math.round(pod * 100) + ' %</span><div class="pruh' + (pod > 0.9 ? ' plno' : '') + '"><i style="width:' + Math.min(100, pod * 100).toFixed(1) + '%"></i></div>'],
    ];
    if (S.vystup === 'mm') {
      radky.push([T('Tisk'), T('kód {a} mm, se zónou {b} mm, štítek {w} × {h} mm', { a: cislo(rz.mmKod), b: cislo(rz.mmKod * (m.n + 2 * S.ticha) / m.n), w: cislo(rz.mmW), h: cislo(rz.mmH) })]);
      radky.push([T('Modul'), T('{m} mm · {px} px při {dpi} dpi', { m: cislo(S.mm / m.n, 2), px: rz.k, dpi: Math.round(rz.dpi) })]);
      radky.push([T('Čte se z'), T('zhruba {cm} cm', { cm: Math.round(rz.mmKod) })]);
    } else {
      radky.push([T('Obrázek'), T('{w} × {h} px, {k} px na modul', { w: rz.W, h: rz.H, k: rz.k })]);
    }
    $('info').innerHTML = radky.map(([a, b]) => '<dt>' + a + '</dt><dd>' + b + '</dd>').join('');
    $('shrnZona').textContent = T('{n} mod. · {ec}', { n: S.ticha, ec: S.ec });
    $('shrnVystup').textContent = S.vystup === 'mm' ? S.mm + ' mm' : rz.W + ' px';
  }
  function vypisVarovani(v) {
    const ul = $('varovani');
    ul.innerHTML = '';
    v.forEach(x => { const li = document.createElement('li'); li.textContent = x.t; if (x.v) li.className = x.v; ul.appendChild(li); });
  }
  function nastavOvereni(stav, text) {
    const el = $('overeni');
    el.className = 'overeni ' + stav;
    el.textContent = text;
  }
  // ověření čitelnosti: vykreslit štítek a přečíst ho jsQR (běžná i inverzní polarita)
  // jsQR u některých obrazů (tečky, pruhy) spadne uvnitř lokátoru – výjimka = nepřečteno
  function cti(data, w, h, inverze) {
    try { return jsQR(data, w, h, { inversionAttempts: inverze || 'dontInvert' }); } catch { return null; }
  }
  function over(st) {
    if (st !== aktualni || typeof jsQR !== 'function') return;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const rozm = document.createElement('canvas'), rctx = rozm.getContext('2d', { willReadFrequently: true });
    // Ověřuje se přesně exportovaný štítek (průhledné pozadí na bílé). jsQR je citlivý na měřítko
    // u modulů s mezerami (tečky, pruhy) – zkusí se několik velikostí a i lehké rozmazání jako u fotoaparátu.
    const POKUSY = [[6, 0], [8, 0], [5, 0], [10, 0], [7, 0.3], [10, 0.35], [4, 0]];
    let r = null, inverzne = false;
    for (const [k, rozmazani] of POKUSY) {
      if (st.r.sirka * k > 2400) continue;
      kresli(ctx, st, k, { bilePozadi: true });
      let zdroj = ctx;
      if (rozmazani) {
        rozm.width = cv.width; rozm.height = cv.height;
        rctx.filter = 'blur(' + (k * rozmazani).toFixed(2) + 'px)';
        rctx.drawImage(cv, 0, 0);
        rctx.filter = 'none';
        zdroj = rctx;
      }
      const img = zdroj.getImageData(0, 0, cv.width, cv.height);
      r = cti(img.data, img.width, img.height, 'dontInvert');
      // 'onlyInvert' v této verzi jsQR vždy spadne – co přečte až 'attemptBoth', je inverzní
      if (!r) { r = cti(img.data, img.width, img.height, 'attemptBoth'); inverzne = !!r; }
      if (r && r.data === st.text) break;
    }
    if (r && r.data === st.text) {
      nastavOvereni('ok', inverzne ? '✓ ' + T('Čitelný – ale jen čtečkami, které umí inverzní kódy') : '✓ ' + T('Ověřeno: kód jde přečíst'));
    } else if (r) {
      nastavOvereni('spatne', '✗ ' + T('Kód se přečetl jinak, než má'));
    } else {
      nastavOvereni('spatne', '✗ ' + T('Čtečka v prohlížeči kód nepřečetla – zkontrolujte kontrast, tichou zónu, logo nebo tvar'));
    }
  }

  // ---------- ovládací prvky vzhledu ----------
  const IKONY_MODULU = {
    ctverec: 'M2 2h8v8H2zM12 12h8v8h-8zM2 22h8v8H2zM22 2h8v8h-8z',
    zaobleny: 'M6 2h4v8H2V6a4 4 0 0 1 4-4zM12 12h8v4a4 4 0 0 1-4 4h-4zM22 2h4a4 4 0 0 1 4 4v4h-8z M2 22h8v8H6a4 4 0 0 1-4-4z',
    tecky: 'M2 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0M2 26a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
    mensi: 'M3 3h6v6H3zM13 13h6v6h-6zM23 3h6v6h-6zM3 23h6v6H3z',
    kapky: 'M6 2h4v8H2V6a4 4 0 0 1 4-4zM12 12h8v4a4 4 0 0 1-4 4h-4zM26 2a4 4 0 0 1 4 4v4h-8V2z',
    svisle: 'M3 6a3 3 0 0 1 6 0v20a3 3 0 0 1-6 0zM13 14a3 3 0 0 1 6 0v4a3 3 0 0 1-6 0zM23 6a3 3 0 0 1 6 0v10a3 3 0 0 1-6 0z',
  };
  const NAZVY_MODULU = { ctverec: 'Čtverce', zaobleny: 'Zaoblené', tecky: 'Tečky', mensi: 'Menší čtverce', kapky: 'Kapky', svisle: 'Svislé pruhy' };
  const NAZVY_OK = { ctverec: 'Hranaté', zaobleny: 'Zaoblené', kruh: 'Kulaté', list: 'Lístek' };
  function vykresliTvary() {
    const mod = $('tvaryModulu'); mod.innerHTML = '';
    Object.keys(NAZVY_MODULU).forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tl'; b.dataset.tvar = k;
      b.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="' + IKONY_MODULU[k] + '"/></svg><span></span>';
      b.querySelector('span').textContent = NAZVY_MODULU[k];
      b.onclick = () => { S.moduly = k; obnov(); };
      mod.appendChild(b);
    });
    const ok = $('tvaryOcek'); ok.innerHTML = '';
    Object.keys(NAZVY_OK).forEach(k => {
      // ikona = první oko z jádra (rámeček s dírou + střed)
      const o = G.cesty({ n: 21, tmavy: () => false }, { oka: k });
      const d = o.oka.match(/M[^M]*/g).slice(0, 2).join('') + o.stredy.match(/M[^M]*/g)[0];
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tl'; b.dataset.oko = k;
      b.innerHTML = '<svg viewBox="-0.5 -0.5 8 8" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg><span></span>';
      b.querySelector('span').textContent = NAZVY_OK[k];
      b.onclick = () => { S.oka = k; obnov(); };
      ok.appendChild(b);
    });
  }

  const VAZBY = [   // id prvku → klíč stavu, typ
    ['ticha', 'ticha', 'int'], ['ukazTichou', 'ukazTichou', 'bool'], ['ec', 'ec'], ['verzeMin', 'verzeMin', 'int'],
    ['barva', 'barva'], ['barvaOka', 'barvaOka'], ['pozadi', 'pozadi'], ['pruhledne', 'pruhledne', 'bool'],
    ['nadpis', 'nadpis'], ['popisekRezim', 'popisekRezim'], ['popisekText', 'popisekText'], ['hesloVPopisku', 'hesloVPopisku', 'bool'],
    ['velPopisek', 'velPopisek', 'num'], ['pismo', 'pismo'], ['maxRadku', 'maxRadku', 'int'], ['barvaTextu', 'barvaTextu'],
    ['ramecek', 'ramecek'], ['tucny', 'tucny', 'bool'],
    ['logoPodil', 'logoPodil', 'num'], ['logoPodklad', 'logoPodklad', 'bool'], ['logoUvolnit', 'logoUvolnit', 'bool'],
    ['px', 'px', 'int'], ['mm', 'mm', 'num'], ['dpi', 'dpi', 'int'], ['nazevSouboru', 'nazevSouboru'],
  ];
  function ovladaceNaStav() {
    VAZBY.forEach(([id, k, t]) => {
      const el = $(id);
      if (!el || document.activeElement === el && el.type !== 'checkbox' && el.type !== 'range') return;
      if (t === 'bool') el.checked = !!S[k]; else if (String(el.value) !== String(S[k])) el.value = S[k];
    });
    $('vystupPx').checked = S.vystup === 'px'; $('vystupMm').checked = S.vystup === 'mm';
    $('poleP').hidden = S.vystup !== 'px'; $('poleMm').hidden = S.vystup !== 'mm';
    $('tichaVal').textContent = T('{n} mod.', { n: S.ticha }) + (S.ticha >= G.TICHA_NORMA ? ' ✓' : ' ⚠');
    $('velPopisekVal').textContent = S.velPopisek + ' %';
    $('logoPodilVal').textContent = Math.round(S.logoPodil * 100) + ' %';
    $('popisekText').hidden = S.popisekRezim !== 'vlastni';
    $('hesloVPopiskuObal').hidden = !(S.typ === 'wifi' && S.popisekRezim === 'shrnuti');
    document.querySelectorAll('#tvaryModulu .tl').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tvar === S.moduly)));
    document.querySelectorAll('#tvaryOcek .tl').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.oko === S.oka)));
    $('shrnPopisek').textContent = [S.nadpis ? T('nadpis') : '', S.popisekRezim !== 'ne' ? $('popisekRezim').selectedOptions[0].textContent : ''].filter(Boolean).join(' + ');
    $('shrnLogo').textContent = logoObr ? T('zapnuto') : '';
    $('btnOdebratLogo').disabled = !logoObr;
  }
  function napojOvladace() {
    VAZBY.forEach(([id, k, t]) => {
      const el = $(id);
      el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (t === 'bool') S[k] = el.checked;
        else if (t === 'int') { const v = parseInt(el.value, 10); if (isNaN(v)) return; S[k] = v; }
        else if (t === 'num') { const v = parseFloat(el.value); if (isNaN(v)) return; S[k] = v; }
        else S[k] = el.value;
        if (id === 'barva' && S._okaStejne !== false) { S.barvaOka = S.barva; if (S.barvaTextu === S._predchoziBarva || !S._predchoziBarva) S.barvaTextu = S.barva; }
        if (id === 'barvaOka') S._okaStejne = S.barvaOka === S.barva;
        S._predchoziBarva = S.barva;
        obnov();
      });
    });
    document.querySelectorAll('input[name=vystup]').forEach(el => el.addEventListener('change', () => { S.vystup = el.value; obnov(); }));
    const vs = $('verzeMin');
    const o0 = document.createElement('option'); o0.value = 0; o0.textContent = T('automaticky (nejmenší)'); vs.appendChild(o0);
    for (let v = 1; v <= 40; v++) { const o = document.createElement('option'); o.value = v; o.textContent = T('aspoň {v} ({n} × {n})', { v, n: v * 4 + 17 }); vs.appendChild(o); }
    $('logoSoubor').addEventListener('change', e => { const f = e.target.files[0]; if (f) nactiLogo(f); e.target.value = ''; });
  }

  // ---------- logo ----------
  function nactiLogo(soubor) {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        // zmenšit na nejvýš 512 px (stačí i pro tisk loga do 30 % kódu) a uložit jako PNG
        const max = 512, sk = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.naturalWidth * sk)); cv.height = Math.max(1, Math.round(img.naturalHeight * sk));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        logoUrl = cv.toDataURL('image/png');
        try { localStorage.setItem(KLIC_LOGO, logoUrl); } catch { info(T('Logo je příliš velké na uložení – po zavření stránky se ztratí.')); }
        nactiLogoUrl(() => {
          if (S.ec !== 'H') { S.ec = 'H'; info(T('Korekce přepnuta na H, aby kód s logem šel přečíst.')); }
          obnov();
        });
      };
      img.onerror = () => chyba(T('Obrázek se nepodařilo načíst.'));
      img.src = r.result;
    };
    r.readAsDataURL(soubor);
  }
  function nactiLogoUrl(hotovo) {
    if (!logoUrl) { logoObr = null; if (hotovo) hotovo(); return; }
    const img = new Image();
    img.onload = () => { logoObr = img; if (hotovo) hotovo(); };
    img.onerror = () => { logoObr = null; logoUrl = ''; if (hotovo) hotovo(); };
    img.src = logoUrl;
  }

  // ---------- export ----------
  function nazevSouboru(pripona) {
    let z = (S.nazevSouboru || '').trim();
    if (!z) {
      const t = obsah();
      const r = G.rozeber(t);
      const p = (r.pole[0] || [])[1] || '';
      z = 'qr-' + (r.typ === 'url' ? (r.pole[1] || [])[1] || 'odkaz' : r.typ === 'wifi' ? 'wifi-' + p : r.typ === 'text' ? 'text' : r.typ + '-' + p);
    }
    z = z.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'qr-kod';
    return z + '.' + pripona;
  }
  function stahni(blob, jmeno) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = jmeno;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function potrebaKodu() {
    if (!aktualni) { chyba(T('Nejdřív zadejte obsah, který se do kódu vejde.')); return false; }
    return true;
  }
  function platnoStitku(st, rz) {
    const cv = document.createElement('canvas');
    kresli(cv.getContext('2d'), st, rz.k);
    return cv;
  }
  async function pngBlob(st, rz) {
    const cv = platnoStitku(st, rz);
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    if (!rz.dpi) return blob;
    const b = G.pngDpi(new Uint8Array(await blob.arrayBuffer()), rz.dpi);
    return new Blob([b], { type: 'image/png' });
  }
  async function exportPng() {
    if (!potrebaKodu()) return;
    const rz = rozmery(aktualni);
    stahni(await pngBlob(aktualni, rz), nazevSouboru('png'));
    doHistorie();
  }
  function svgText(st, rezim) {
    const logo = st.logo && logoUrl ? { href: logoUrl, plocha: st.logo, podklad: S.logoPodklad } : null;
    const rz = rozmery(st, rezim);
    return G.svg(st.r, st.c, {
      barva: S.barva, barvaOka: S.barvaOka, pozadi: S.pozadi, pruhledne: S.pruhledne, barvaTextu: S.barvaTextu, barvaRamecku: S.barvaTextu,
      moduly: S.moduly, oka: S.oka, pismo: PISMA[S.pismo], tucny: S.tucny, titulek: st.text.slice(0, 200),
    }, (rezim || S.vystup) === 'mm' ? { mm: S.mm } : { px: rz.W }, logo);
  }
  function exportSvg() {
    if (!potrebaKodu()) return;
    stahni(new Blob([svgText(aktualni)], { type: 'image/svg+xml' }), nazevSouboru('svg'));
    doHistorie();
  }
  let jspdfSlib = null;
  function nactiJspdf() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    if (jspdfSlib) return jspdfSlib;
    jspdfSlib = new Promise((ok, ne) => {
      const s = document.createElement('script');
      s.src = 'lib/jspdf.umd.min.js';
      s.onload = () => ok(window.jspdf); s.onerror = () => { jspdfSlib = null; ne(new Error('jsPDF')); };
      document.head.appendChild(s);
    });
    return jspdfSlib;
  }
  const PAPIRY = { a4: [210, 297], a4l: [297, 210], a5: [148, 210], letter: [215.9, 279.4] };
  async function exportPdf() {
    if (!potrebaKodu()) return;
    let lib;
    try { lib = await nactiJspdf(); } catch { return chyba(T('Knihovnu pro PDF se nepodařilo načíst.')); }
    const rz = rozmery(aktualni, 'mm');
    const doc = new lib.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    let w = rz.mmW, h = rz.mmH;
    const maxW = 190, maxH = 277;
    if (w > maxW || h > maxH) { const s = Math.min(maxW / w, maxH / h); w *= s; h *= s; info(T('Štítek je větší než A4 – v PDF je zmenšený.')); }
    const cv = platnoStitku(aktualni, rz);
    doc.addImage(cv.toDataURL('image/png'), 'PNG', (210 - w) / 2, 20, w, h, undefined, 'FAST');
    doc.setProperties({ title: 'QR', subject: aktualni.text.slice(0, 200) });
    stahni(doc.output('blob'), nazevSouboru('pdf'));
    doHistorie();
  }
  async function kopirovat() {
    if (!potrebaKodu()) return;
    try {
      const rz = rozmery(aktualni);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob(aktualni, rz) })]);
      info(T('Obrázek je ve schránce.'));
      doHistorie();
    } catch {
      chyba(T('Prohlížeč nedovolil kopírovat obrázek. Použijte stažení PNG.'));
    }
  }
  async function kopirovatText() {
    const t = obsah();
    if (!t) return;
    try { await navigator.clipboard.writeText(t); info(T('Text je ve schránce.')); } catch { chyba(T('Kopírování se nepovedlo.')); }
  }
  function tisk() {
    if (!potrebaKodu()) return;
    const rz = rozmery(aktualni, 'mm');
    const cv = platnoStitku(aktualni, rz);
    const t = $('tisk');
    t.innerHTML = '';
    const d = document.createElement('div'); d.className = 'jeden';
    const img = new Image();
    img.src = cv.toDataURL('image/png');
    img.style.width = Math.min(rz.mmW, 190) + 'mm';
    img.alt = 'QR';
    d.appendChild(img); t.appendChild(d);
    img.decode().catch(() => {}).then(() => { doHistorie(); window.print(); });
  }

  // ---------- historie ----------
  function nactiSeznam(k) { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function ulozSeznam(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plné úložiště */ } }
  function doHistorie() {
    const text = obsah();
    if (!text) return;
    const h = nactiSeznam(KLIC_HIST).filter(x => x.text !== text);
    h.unshift({ cas: Date.now(), typ: S.typ, data: JSON.parse(JSON.stringify(aktualniData())), text });
    ulozSeznam(KLIC_HIST, h.slice(0, 30));
  }
  function vykresliHistorii() {
    const box = $('nabHistorie');
    box.innerHTML = '';
    const h = nactiSeznam(KLIC_HIST);
    const tit = document.createElement('div'); tit.className = 'titulek'; tit.textContent = T('Naposledy uložené'); box.appendChild(tit);
    if (!h.length) { const p = document.createElement('div'); p.className = 'prazdne'; p.textContent = T('Zatím nic – kód se sem zapíše při uložení nebo tisku.'); box.appendChild(p); return; }
    h.forEach(x => {
      const b = document.createElement('button');
      b.className = 'tl hist-polozka'; b.type = 'button';
      const typ = TYPY.find(t => t.id === x.typ) || TYPY[1];
      const sp = document.createElement('span'); sp.dataset.i18n = 'ne';
      sp.textContent = typ.ikona + ' ' + G.shrnuti(x.text, { heslo: false }).split('\n')[0];
      const sm = document.createElement('small');
      sm.textContent = window.I18N ? I18N.datum(new Date(x.cas), { dateStyle: 'short', timeStyle: 'short' }) : new Date(x.cas).toLocaleString();
      b.append(sp, sm);
      b.onclick = () => { S.typ = x.typ; S.data[x.typ] = Object.assign(VYCHOZI_DATA()[x.typ] || {}, x.data); zavriNabidky(); prepniRezim('tvorba'); vykresliTypy(); vykresliFormular(); obnov(); };
      box.appendChild(b);
    });
    box.appendChild(document.createElement('hr'));
    const sm = document.createElement('button'); sm.className = 'tl'; sm.type = 'button'; sm.textContent = '🗑 ' + T('Vymazat historii');
    sm.onclick = async () => { zavriNabidky(); if (await Dialog.potvrd(T('Vymazat historii uložených kódů?'))) ulozSeznam(KLIC_HIST, []); };
    box.appendChild(sm);
  }

  // ---------- styly ----------
  const STYLY = {
    klasicky: { moduly: 'ctverec', oka: 'ctverec', barva: '#000000', barvaOka: '#000000', pozadi: '#ffffff', barvaTextu: '#000000', ramecek: 'zadny', pruhledne: false },
    zaobleny: { moduly: 'zaobleny', oka: 'zaobleny', barva: '#111111', barvaOka: '#111111', pozadi: '#ffffff', barvaTextu: '#111111', pruhledne: false },
    tecky: { moduly: 'tecky', oka: 'kruh', barva: '#1d1d1f', barvaOka: '#1d1d1f', pozadi: '#ffffff', barvaTextu: '#1d1d1f', pruhledne: false },
    firemni: { moduly: 'zaobleny', oka: 'zaobleny', barva: '#163f7a', barvaOka: '#0a2552', pozadi: '#ffffff', barvaTextu: '#0a2552', pruhledne: false },
    listek: { moduly: 'kapky', oka: 'list', barva: '#1f5e2f', barvaOka: '#123d1d', pozadi: '#ffffff', barvaTextu: '#123d1d', pruhledne: false },
    cedulka: { moduly: 'ctverec', oka: 'zaobleny', barva: '#000000', barvaOka: '#000000', pozadi: '#ffffff', barvaTextu: '#000000', ramecek: 'zaobleny', popisekRezim: 'shrnuti', tucny: true },
  };
  function pouzijStyl(k) {
    Object.assign(S, STYLY[k]);
    if (k === 'cedulka' && !S.nadpis) S.nadpis = T('Naskenujte mě');
    S._okaStejne = S.barvaOka === S.barva;
    obnov();
  }

  // ---------- dávka ----------
  let davkaPolozky = [], casDavky = 0;
  function popisekDavky(p) {
    const d = S.davka;
    return d.popisek === 'sloupec' ? p.popisek : d.popisek === 'ne' ? '' : null;   // null = podle návrhu
  }
  function obnovDavku() {
    uloz();
    clearTimeout(casDavky);
    casDavky = setTimeout(() => {
      const box = $('davkaNahled');
      box.innerHTML = '';
      davkaPolozky = G.davka(S.davka.text);
      let spatne = 0;
      const ukaz = davkaPolozky.slice(0, 60);
      davkaPolozky.forEach((p, i) => {
        let st = null, chybaText = '';
        try { st = stitek(p.obsah, { popisek: popisekDavky(p) }); } catch (e) { chybaText = e.kod === 'kapacita' ? T('příliš dlouhý obsah') : String(e.message || e); spatne++; }
        p.st = st;
        if (i >= ukaz.length) return;
        const fig = document.createElement('figure');
        const cap = document.createElement('figcaption'); cap.dataset.i18n = 'ne';
        if (st) {
          const cv = document.createElement('canvas');
          kresli(cv.getContext('2d'), st, Math.max(2, Math.ceil(240 / st.r.sirka)));
          cv.style.width = '100%';
          fig.appendChild(cv);
          cap.textContent = p.obsah;
        } else { fig.className = 'spatne'; cap.textContent = '✗ ' + chybaText + ': ' + p.obsah; }
        fig.appendChild(cap);
        box.appendChild(fig);
      });
      const arch = rozvrhArchu();
      let t = T('{n} kódů', { n: davkaPolozky.length });
      if (spatne) t += ' · ' + T('{n} s chybou', { n: spatne });
      if (arch) t += ' · ' + T('{s} × {r} na stránku, {p} str.', { s: arch.sloupcu, r: arch.radku, p: Math.max(1, Math.ceil((davkaPolozky.length - spatne) / (arch.sloupcu * arch.radku))) });
      if (davkaPolozky.length > ukaz.length) t += ' · ' + T('náhled prvních {n}', { n: ukaz.length });
      $('davkaSouhrn').textContent = t;
    }, 200);
  }
  function rozvrhArchu() {
    const ok = davkaPolozky.filter(p => p.st);
    if (!ok.length) return null;
    const d = S.davka, [pw, ph] = PAPIRY[d.papir] || PAPIRY.a4;
    const bw = Math.max(...ok.map(p => d.mm * p.st.r.sirka / p.st.m.n));
    const bh = Math.max(...ok.map(p => d.mm * p.st.r.vyska / p.st.m.n));
    const uw = pw - 2 * d.okraj, uh = ph - 2 * d.okraj;
    const sloupcu = Math.max(1, Math.floor((uw + d.mezera) / (bw + d.mezera)));
    const radku = Math.max(1, Math.floor((uh + d.mezera) / (bh + d.mezera)));
    return { ok, pw, ph, bw, bh, sloupcu, radku, x0: (pw - (sloupcu * bw + (sloupcu - 1) * d.mezera)) / 2, y0: d.okraj };
  }
  function kRozliseni(st) { return Math.max(2, Math.ceil(S.davka.mm / 25.4 * 300 / st.m.n)); }
  async function davkaPdf() {
    const a = rozvrhArchu();
    if (!a) return chyba(T('Seznam neobsahuje žádný platný kód.'));
    let lib;
    try { lib = await nactiJspdf(); } catch { return chyba(T('Knihovnu pro PDF se nepodařilo načíst.')); }
    const d = S.davka;
    const doc = new lib.jsPDF({ unit: 'mm', format: [a.pw, a.ph], orientation: a.pw > a.ph ? 'landscape' : 'portrait' });
    const naStranu = a.sloupcu * a.radku;
    a.ok.forEach((p, i) => {
      if (i && i % naStranu === 0) doc.addPage([a.pw, a.ph], a.pw > a.ph ? 'landscape' : 'portrait');
      const j = i % naStranu, sl = j % a.sloupcu, ra = Math.floor(j / a.sloupcu);
      const x = a.x0 + sl * (a.bw + d.mezera), y = a.y0 + ra * (a.bh + d.mezera);
      const w = d.mm * p.st.r.sirka / p.st.m.n, h = d.mm * p.st.r.vyska / p.st.m.n;
      const cv = document.createElement('canvas');
      kresli(cv.getContext('2d'), p.st, kRozliseni(p.st));
      doc.addImage(cv.toDataURL('image/png'), 'PNG', x + (a.bw - w) / 2, y + (a.bh - h) / 2, w, h, undefined, 'FAST');
      if (d.znacky) {
        doc.setDrawColor(170); doc.setLineWidth(0.1);
        if (doc.setLineDashPattern) doc.setLineDashPattern([1, 1], 0);
        doc.rect(x, y, a.bw, a.bh);
        if (doc.setLineDashPattern) doc.setLineDashPattern([], 0);
      }
    });
    stahni(doc.output('blob'), 'qr-arch.pdf');
  }
  function davkaTisk() {
    const a = rozvrhArchu();
    if (!a) return chyba(T('Seznam neobsahuje žádný platný kód.'));
    const d = S.davka, t = $('tisk');
    t.innerHTML = '';
    const arch = document.createElement('div'); arch.className = 'arch';
    arch.style.gridTemplateColumns = 'repeat(' + a.sloupcu + ',' + a.bw.toFixed(2) + 'mm)';
    arch.style.gap = d.mezera + 'mm';
    const sliby = [];
    a.ok.forEach(p => {
      const b = document.createElement('div'); b.className = 'bunka' + (d.znacky ? ' znacky' : '');
      b.style.width = a.bw.toFixed(2) + 'mm'; b.style.height = a.bh.toFixed(2) + 'mm';
      const cv = document.createElement('canvas');
      kresli(cv.getContext('2d'), p.st, kRozliseni(p.st));
      const img = new Image(); img.src = cv.toDataURL('image/png');
      img.style.width = (d.mm * p.st.r.sirka / p.st.m.n).toFixed(2) + 'mm';
      sliby.push(img.decode().catch(() => {}));
      b.appendChild(img); arch.appendChild(b);
    });
    t.appendChild(arch);
    Promise.all(sliby).then(() => window.print());
  }
  function davkaSvg() {
    const ok = davkaPolozky.filter(p => p.st);
    if (!ok.length) return chyba(T('Seznam neobsahuje žádný platný kód.'));
    if (ok.length > 20) info(T('Prohlížeč může hromadné stahování zablokovat – povolte ho, nebo použijte arch PDF.'));
    const mm = S.mm; S.mm = S.davka.mm;
    ok.forEach((p, i) => setTimeout(() => {
      const puv = S.mm; S.mm = S.davka.mm;
      stahni(new Blob([svgText(p.st, 'mm')], { type: 'image/svg+xml' }), 'qr-' + String(i + 1).padStart(3, '0') + '.svg');
      S.mm = puv;
    }, i * 250));
    S.mm = mm;
  }

  // ---------- čtečka ----------
  let proud = null, skenuje = false, posledni = '', posledniCas = 0;
  const video = $('video'), cteniPlatno = document.createElement('canvas'), cteniCtx = cteniPlatno.getContext('2d', { willReadFrequently: true });
  async function kameraStart(id) {
    kameraStop();
    try {
      proud = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : { facingMode: 'environment', width: { ideal: 1280 } } });
    } catch (e) {
      return chyba(T('Kameru se nepodařilo spustit: {zprava}', { zprava: e.message || e.name }));
    }
    video.srcObject = proud;
    $('kamera').hidden = false; $('kameraPrazdna').hidden = true;
    try { await video.play(); } catch { /* autoplay */ }
    skenuje = true;
    requestAnimationFrame(skenuj);
    try {
      const zar = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const sel = $('vyberKamery');
      const akt = proud.getVideoTracks()[0] && proud.getVideoTracks()[0].getSettings().deviceId;
      sel.innerHTML = '';
      zar.forEach((d, i) => { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || T('Kamera {n}', { n: i + 1 }); if (d.deviceId === akt) o.selected = true; sel.appendChild(o); });
      $('poleKamery').hidden = zar.length < 2;
    } catch { /* nevadí */ }
  }
  function kameraStop() {
    skenuje = false;
    if (proud) { proud.getTracks().forEach(t => t.stop()); proud = null; }
    video.srcObject = null;
    $('kamera').hidden = true; $('kameraPrazdna').hidden = false;
  }
  let casSnimku = 0;
  function skenuj(t) {
    if (!skenuje) return;
    if (t - casSnimku > 120 && video.readyState >= video.HAVE_ENOUGH_DATA) {
      casSnimku = t;
      const sk = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
      cteniPlatno.width = Math.round(video.videoWidth * sk); cteniPlatno.height = Math.round(video.videoHeight * sk);
      cteniCtx.drawImage(video, 0, 0, cteniPlatno.width, cteniPlatno.height);
      const img = cteniCtx.getImageData(0, 0, cteniPlatno.width, cteniPlatno.height);
      const r = cti(img.data, img.width, img.height, 'attemptBoth');
      if (r && r.data && !(r.data === posledni && t - posledniCas < 3000)) {
        posledni = r.data; posledniCas = t;
        $('zamerovac').classList.add('nasel');
        setTimeout(() => $('zamerovac').classList.remove('nasel'), 600);
        if (navigator.vibrate) navigator.vibrate(80);
        zobrazVysledek(r.data);
        if (!S.skenovatDal) { kameraStop(); return; }
      }
    }
    requestAnimationFrame(skenuj);
  }
  function prectiObrazek(soubor) {
    if (!soubor || !/^image\//.test(soubor.type)) return chyba(T('Vyberte obrázek.'));
    const url = URL.createObjectURL(soubor);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // zkusit víc měřítek: velké fotky zmenšit, malé snímky zvětšit
      const nej = Math.max(img.naturalWidth, img.naturalHeight);
      for (const cil of [1600, 1000, 2400, 600]) {
        const sk = Math.min(cil / nej, nej < 400 ? 4 : 1.5);
        cteniPlatno.width = Math.max(1, Math.round(img.naturalWidth * sk)); cteniPlatno.height = Math.max(1, Math.round(img.naturalHeight * sk));
        cteniCtx.fillStyle = '#fff'; cteniCtx.fillRect(0, 0, cteniPlatno.width, cteniPlatno.height);
        cteniCtx.drawImage(img, 0, 0, cteniPlatno.width, cteniPlatno.height);
        const d = cteniCtx.getImageData(0, 0, cteniPlatno.width, cteniPlatno.height);
        const r = cti(d.data, d.width, d.height, 'attemptBoth');
        if (r && r.data) return zobrazVysledek(r.data);
      }
      chyba(T('V obrázku se nepodařilo najít QR kód.'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); chyba(T('Obrázek se nepodařilo načíst.')); };
    img.src = url;
  }
  const IKONA_TYPU = { url: '🔗', text: '📝', wifi: '📶', vcard: '👤', email: '✉️', sms: '💬', tel: '📞', geo: '📍', udalost: '📅', platba: '💳' };
  function zobrazVysledek(text, bezHistorie) {
    const r = G.rozeber(text);
    if (!bezHistorie) {
      const h = nactiSeznam(KLIC_CTENI).filter(x => x.text !== text);
      h.unshift({ cas: Date.now(), text });
      ulozSeznam(KLIC_CTENI, h.slice(0, 30));
      vykresliCteniHistorii();
    }
    const box = $('vysledek');
    box.hidden = false; box.innerHTML = '';
    const h2 = document.createElement('h2');
    h2.textContent = (IKONA_TYPU[r.typ] || '🔲') + ' ' + T(r.nazev);
    box.appendChild(h2);
    if (r.varovani && r.varovani.length) {
      const ul = document.createElement('ul'); ul.className = 'varovani';
      r.varovani.forEach(v => { const li = document.createElement('li'); li.className = 'vazne'; li.textContent = T(v); ul.appendChild(li); });
      box.appendChild(ul);
    }
    const tab = document.createElement('table');
    r.pole.forEach(([k, v]) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.textContent = T(k);
      const td = document.createElement('td');
      const sp = document.createElement('span'); sp.dataset.i18n = 'ne'; sp.textContent = v;
      if (k === 'Doména') sp.style.fontWeight = '700';
      td.appendChild(sp);
      if (['Heslo', 'Číslo', 'Telefon', 'E-mail', 'Komu', 'Účet (IBAN)', 'Adresa', 'Síť'].includes(k)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tl'; b.textContent = '📋'; b.title = T('Kopírovat');
        b.onclick = () => navigator.clipboard.writeText(v).then(() => info(T('Zkopírováno.')), () => chyba(T('Kopírování se nepovedlo.')));
        td.appendChild(b);
      }
      tr.append(th, td); tab.appendChild(tr);
    });
    box.appendChild(tab);
    const akce = document.createElement('div'); akce.className = 'akce';
    const tl = (t, fn, hlavni) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tl' + (hlavni ? ' hlavni-tl' : ''); b.textContent = t; b.onclick = fn; akce.appendChild(b); };
    tl('📋 ' + T('Kopírovat text'), () => navigator.clipboard.writeText(text).then(() => info(T('Zkopírováno.')), () => chyba(T('Kopírování se nepovedlo.'))));
    if (r.odkaz) tl('↗ ' + T(r.typ === 'geo' ? 'Otevřít mapu' : 'Otevřít odkaz'), async () => {
      if (r.varovani && r.varovani.length && !(await Dialog.potvrd(T('Odkaz má varování. Opravdu otevřít {u}?', { u: r.odkaz })))) return;
      window.open(r.odkaz, '_blank', 'noopener');
    }, !(r.varovani && r.varovani.length));
    if (r.typ === 'email' || r.typ === 'tel' || r.typ === 'sms') tl('↗ ' + T('Otevřít v aplikaci'), () => { location.href = r.typ === 'sms' ? 'sms:' + r.data.cislo + (r.data.zprava ? '?body=' + encodeURIComponent(r.data.zprava) : '') : text; });
    if (r.typ === 'vcard') tl('👤 ' + T('Uložit kontakt (.vcf)'), () => {
      const v = /^BEGIN:VCARD/i.test(text.trim()) ? text : G.sestav('vcard', r.data);
      stahni(new Blob([v], { type: 'text/vcard' }), 'kontakt.vcf');
    });
    if (r.typ === 'udalost') tl('📅 ' + T('Přidat do kalendáře (.ics)'), () => stahni(new Blob([icsSoubor(text)], { type: 'text/calendar' }), 'udalost.ics'));
    if (r.typ !== 'platba') tl('✎ ' + T('Upravit v generátoru'), () => {
      const typ = POLE[r.typ] ? r.typ : 'text';
      S.typ = typ;
      S.data[typ] = Object.assign(VYCHOZI_DATA()[typ] || {}, typ === 'text' ? { text } : r.data);
      prepniRezim('tvorba'); vykresliTypy(); vykresliFormular(); obnov();
    });
    box.appendChild(akce);
    const det = document.createElement('details');
    det.innerHTML = '<summary></summary><div class="surovy" data-i18n="ne"></div>';
    det.querySelector('summary').textContent = T('Přesný obsah kódu ({n} znaků)', { n: text.length });
    det.querySelector('.surovy').textContent = text;
    box.appendChild(det);
  }
  function icsSoubor(text) {
    let t = text.trim().replace(/\r?\n/g, '\r\n');
    if (/^BEGIN:VCALENDAR/i.test(t)) return t;
    const ted = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    if (!/\r\nUID:/i.test(t)) t = t.replace(/^BEGIN:VEVENT/i, 'BEGIN:VEVENT\r\nUID:' + ted + '-' + Math.random().toString(36).slice(2) + '@qr');
    if (!/\r\nDTSTAMP:/i.test(t)) t = t.replace(/^BEGIN:VEVENT/i, 'BEGIN:VEVENT\r\nDTSTAMP:' + ted);
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//QR generator//CS\r\n' + t + '\r\nEND:VCALENDAR\r\n';
  }
  function vykresliCteniHistorii() {
    const box = $('cteniHistorie');
    box.innerHTML = '';
    const h = nactiSeznam(KLIC_CTENI);
    $('shrnCteni').textContent = h.length ? String(h.length) : '';
    if (!h.length) { const p = document.createElement('div'); p.className = 'napoveda'; p.textContent = T('Zatím nic nepřečteno.'); box.appendChild(p); return; }
    h.forEach(x => {
      const r = G.rozeber(x.text);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tl';
      const sp = document.createElement('span'); sp.dataset.i18n = 'ne'; sp.textContent = (IKONA_TYPU[r.typ] || '🔲') + ' ' + G.shrnuti(x.text, { heslo: false }).split('\n')[0];
      const sm = document.createElement('small'); sm.textContent = window.I18N ? I18N.datum(new Date(x.cas), { dateStyle: 'short', timeStyle: 'short' }) : new Date(x.cas).toLocaleString();
      b.append(sp, sm);
      b.onclick = () => zobrazVysledek(x.text, true);
      box.appendChild(b);
    });
  }

  // ---------- režimy, nabídky, příkazy ----------
  function prepniRezim(r) {
    S.rezim = r;
    ['tvorba', 'davka', 'cteni'].forEach(id => { $(id).hidden = id !== r; });
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
    if (r !== 'cteni') kameraStop();
    if (r === 'davka') obnovDavku();
    if (r === 'cteni') vykresliCteniHistorii();
    if (r === 'tvorba') obnov();
    uloz();
  }
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const n = $(b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky();
    if (bylo) return;
    if (n.id === 'nabHistorie') vykresliHistorii();
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
  }));
  const PRIKAZY = {
    png: () => (S.rezim === 'davka' ? davkaPdf() : exportPng()),
    svg: exportSvg, pdf: () => (S.rezim === 'davka' ? davkaPdf() : exportPdf()), kopirovat, kopirovatText,
    tisk: () => (S.rezim === 'davka' ? davkaTisk() : tisk()),
    davkaPdf, davkaTisk, davkaSvg,
    vychozi: () => { Object.assign(S, JSON.parse(JSON.stringify(VZHLED))); S._okaStejne = true; obnov(); },
    prohoditBarvy: () => { const a = S.barva; S.barva = S.pozadi; S.pozadi = a; S.barvaOka = S.barva; S.barvaTextu = S.barva; S.pruhledne = false; obnov(); },
    odebratLogo: () => { logoObr = null; logoUrl = ''; try { localStorage.removeItem(KLIC_LOGO); } catch { /* nic */ } obnov(); },
    upravitRucne: () => { const t = obsah(); S.typ = 'text'; S.data.text = { text: t }; vykresliTypy(); vykresliFormular(); obnov(); },
    napoveda: () => $('pomoc').showModal(),
    zavritPomoc: () => $('pomoc').close(),
    kameraStart: () => kameraStart(), kameraStop,
    smazatCteni: async () => { if (await Dialog.potvrd(T('Vymazat seznam přečtených kódů?'))) { ulozSeznam(KLIC_CTENI, []); vykresliCteniHistorii(); } },
  };
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-styl]');
    if (s) { zavriNabidky(); prepniRezim('tvorba'); return pouzijStyl(s.dataset.styl); }
    const r = e.target.closest('[data-rezim]');
    if (r) { zavriNabidky(); return prepniRezim(r.dataset.rezim); }
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) { e.stopPropagation(); zavriNabidky(); const f = PRIKAZY[b.dataset.prikaz]; if (f) f(); return; }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', () => { zavriNabidky(); if (S.rezim === 'tvorba') obnov(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') zavriNabidky();
    if (e.key === 'F1') { e.preventDefault(); PRIKAZY.napoveda(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); PRIKAZY.png(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && S.rezim !== 'cteni') { e.preventDefault(); PRIKAZY.tisk(); }
  });
  // vložení obrázku ze schránky / přetažení (čtečka)
  document.addEventListener('paste', e => {
    if (S.rezim !== 'cteni') return;
    const f = [...(e.clipboardData && e.clipboardData.files || [])].find(x => /^image\//.test(x.type));
    if (f) { e.preventDefault(); prectiObrazek(f); }
  });
  const cil = $('cteni');
  cil.addEventListener('dragover', e => { e.preventDefault(); $('kameraPrazdna').classList.add('nad'); });
  cil.addEventListener('dragleave', () => $('kameraPrazdna').classList.remove('nad'));
  cil.addEventListener('drop', e => { e.preventDefault(); $('kameraPrazdna').classList.remove('nad'); const f = e.dataTransfer.files[0]; if (f) prectiObrazek(f); });
  $('cteniSoubor').addEventListener('change', e => { const f = e.target.files[0]; if (f) prectiObrazek(f); e.target.value = ''; });
  $('vyberKamery').addEventListener('change', e => kameraStart(e.target.value));
  $('skenovatDal').checked = !!S.skenovatDal;
  $('skenovatDal').addEventListener('change', e => { S.skenovatDal = e.target.checked; uloz(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) kameraStop(); });

  // dávka – ovládání
  const DAVKA_VAZBY = [['davkaText', 'text'], ['davkaPopisek', 'popisek'], ['davkaMm', 'mm', 'num'], ['davkaMezera', 'mezera', 'num'], ['davkaPapir', 'papir'], ['davkaOkraj', 'okraj', 'num'], ['davkaZnacky', 'znacky', 'bool']];
  DAVKA_VAZBY.forEach(([id, k, t]) => {
    const el = $(id);
    if (t === 'bool') el.checked = !!S.davka[k]; else el.value = S.davka[k];
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (t === 'bool') S.davka[k] = el.checked;
      else if (t === 'num') { const v = parseFloat(el.value); if (isNaN(v) || v < 0) return; S.davka[k] = v; }
      else S.davka[k] = el.value;
      obnovDavku();
    });
  });
  $('davkaSoubor').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { S.davka.text = t.replace(/^﻿/, ''); $('davkaText').value = S.davka.text; obnovDavku(); });
    e.target.value = '';
  });

  // ---------- start ----------
  if (window.self === window.top) document.body.classList.add('samostatne');
  vykresliTypy();
  vykresliFormular();
  vykresliTvary();
  napojOvladace();
  nactiLogoUrl(() => prepniRezim(S.rezim || 'tvorba'));

  // háčky pro testy
  window.QR_GEN_UI = {
    stav: () => S, aktualni: () => aktualni, obnov, prepniRezim, zobrazVysledek, stitek, rozmery, svgText, pngBlob,
    nastav: (o) => { Object.assign(S, o); vykresliTypy(); vykresliFormular(); obnov(); },
    overText: () => $('overeni').textContent,
  };
})();
