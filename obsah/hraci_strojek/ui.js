/* ============================================================
   hraci_strojek/ui.js – ovládání stránky Hrací strojek.
   Poloha pásku `poz` je v ticích (24 = doba), záporná před první dobou. Hraje buď hodinami zvuku (tlačítko), nebo rukou (klika).
   Úložiště: webapp_hraci_strojek { akt, moje: [skladba], nast, vyr: {15: rozměry, 30: rozměry} }. Odkaz se skladbou: #p=…
   ============================================================ */
(function () {
'use strict';
const H = window.HRACI, M = window.HRACI_MELODIE, Z = window.HRACI_ZVUK, V = window.HRACI_VYROBA, P = window.PAPIR, TPD = H.TPD, START = -TPD;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const t = (s, p) => (window.I18N ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (c, j) => p[j] ?? c) : s), locale = () => (window.I18N && I18N.locale) || 'cs-CZ';
const el = (z, trida, text) => { const e = document.createElement(z); if (trida) e.className = trida; if (text != null) e.textContent = text; return e; }, cis = (x, d = 0) => x.toLocaleString(locale(), { maximumFractionDigits: d, minimumFractionDigits: d });
const chyba = s => { if (typeof Dialog !== 'undefined') Dialog.chyba(s); }, info = s => { if (typeof Dialog !== 'undefined') Dialog.info(s); };

/* ---------- stav a úložiště ---------- */
const KLIC = 'webapp_hraci_strojek'; let ul = {}; try { ul = JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch { /* poškozený zápis – začít znovu */ }
const n0 = ul.nast || {}, nast = { skrin: Z.SKRINE[n0.skrin] ? n0.skrin : 'drevo', hlas: n0.hlas >= 0 && n0.hlas <= 1 ? +n0.hlas : .8, chod: n0.chod !== false, pero: !!n0.pero, verny: n0.verny !== false, dokola: !!n0.dokola, mrizka: [24, 12, 8, 6].includes(n0.mrizka) ? n0.mrizka : 12 };
const moje = (Array.isArray(ul.moje) ? ul.moje : []).map(H.uprav).filter(Boolean), vyr = ul.vyr && typeof ul.vyr === 'object' ? ul.vyr : {};
const vestavena = id => { const z = M.find(x => x.id === id) || M[0], s = H.sloz(z); return { ...s, n: t(s.n), a: t(s.a) }; };
let skl = null, zOdkazu = false; { const m = /[#&]p=([\w-]+)/.exec(location.hash); if (m) try { skl = H.dekoduj(m[1]); zOdkazu = !!skl; } catch { setTimeout(() => chyba(t('Odkaz se skladbou je neúplný.')), 400); } } skl = skl || H.uprav(ul.akt) || vestavena('radost');
let zapisT = 0; const zapis = () => { clearTimeout(zapisT); zapisT = 0; try { localStorage.setItem(KLIC, JSON.stringify({ akt: skl, moje, nast, vyr })); return true; } catch { chyba(t('Uložení se nepovedlo, úložiště prohlížeče je plné.')); return false; } }, uloz = () => { clearTimeout(zapisT); zapisT = setTimeout(zapis, 400); }; addEventListener('pagehide', () => { if (zapisT) zapis(); });

let zpet = [], znovu = [], tiche = new Set(), pohled = 'strojek', scena = null;
const otisk = () => JSON.stringify(skl);
/** Každá změna skladby jde tudy: krok zpět, kontrola, překreslení. */
function zmen(nova, slouc) { const o = otisk(); if (JSON.stringify(nova) === o) return; if (!slouc || zpet.slouc !== slouc) { zpet.push(o); if (zpet.length > 200) zpet.shift(); } zpet.slouc = slouc || null; znovu = []; const stroj = skl.s !== nova.s; skl = nova; obnov(stroj); uloz(); }
function krok(z, do_) { if (!z.length) return; do_.push(otisk()); zpet.slouc = null; const s = skl.s; skl = JSON.parse(z.pop()); ed.vyber.clear(); obnov(s !== skl.s); uloz(); }
const zarovnej = d => { if (!d.length) return 0; const b = skl.m * TPD, p = skl.p * TPD; return Math.ceil((d[d.length - 1][0] + 1 - p) / b) * b + p; };
const zmenDirky = d => zmen({ ...skl, d, k: Math.max(zarovnej(d), Math.min(skl.k, zarovnej(d) + skl.m * TPD)) });
/** Otevře jinou skladbu; vrátit se jde tlačítkem Zpět. */
function otevri(s) { stop(); zmen({ ...s }); if (ed) { ed.nove(); $('#obalPasku').scrollLeft = 0; } naPozici(START); }

/* ---------- hodiny a hraní ---------- */
let poz = START, bezi = false, hor = null, segs = [], ukaz = [], casovac = 0, pero = 1, hodP = null;
const rychlost = () => skl.t / 60 * TPD, konecT = () => H.konec(skl), rZ = m => H.strojek(skl.s).tony.indexOf(m), pan = m => { const n = H.strojek(skl.s).tony.length; return (rZ(m) / (n - 1) - .5) * .7; };
const od = x => { let a = 0, b = skl.d.length; while (a < b) { const m = a + b >> 1; if (skl.d[m][0] < x) a = m + 1; else b = m; } return a; };
/* zvukové hodiny; když se zvuk nerozběhne (žádné zařízení), jede se podle hodin stránky a hraje se hned */
const hodiny = () => (hodP ? (performance.now() - hodP.t) / 1000 + hodP.z : Z.cas());
function zazni(d, kdy) { if (nast.verny && tiche.has(skl.d.indexOf(d))) return false; Z.hraj(d[1] + H.strojek(skl.s).zneni, hodP ? 0 : kdy, pan(d[1])); return true; }
function planuj() {
  if (!bezi) return; const ted = hodiny(), dopredu = document.hidden ? 1.6 : .16; if (hor.t < ted - .5) hor.t = ted + .02;
  while (hor.t < ted + dopredu && !hor.konec) {
    const dt = .02; if (nast.pero) pero = Math.max(0, pero - dt / 45); const k = nast.pero ? Math.min(1, Math.pow(pero / .3, .7)) : 1, v = rychlost() * k, p2 = hor.p + v * dt; if (k < .06) { hor.konec = true; break; }
    for (let i = od(hor.p); i < skl.d.length && skl.d[i][0] < p2; i++) { const d = skl.d[i], kdy = hor.t + (d[0] - hor.p) / v; if (zazni(d, kdy)) ukaz.push([kdy, d]); }
    if (Math.floor(p2 / 12) !== Math.floor(hor.p / 12) && !hodP) Z.cvak(hor.t); segs.push([hor.t, hor.p, v]); hor.p = p2; hor.t += dt; if (hor.p >= konecT() + TPD) { if (nast.dokola) { hor.p = START; } else hor.konec = true; }
  }
}
function hraj() { if (!Z.start()) hodP = { t: performance.now(), z: 0 }; else hodP = null; if (poz >= konecT() - 1) poz = START; pero = 1; bezi = true; hor = { t: hodiny() + .06, p: poz }; segs = []; ukaz = []; const z = Z.cas(); clearInterval(casovac); casovac = setInterval(planuj, 40); planuj(); if (!hodP) setTimeout(() => { if (bezi && !hodP && Z.cas() - z < .05) { Z.ticho(); hodP = { t: performance.now(), z: 0 }; hor = { t: .03, p: poz }; segs = []; ukaz = []; } }, 700); tlHrat(); rada(); smycka(); }
function stop() { if (!bezi) return; bezi = false; clearInterval(casovac); Z.ticho(); segs = []; ukaz = []; tlHrat(); }
function naPozici(p) { const h = bezi; if (h) stop(); poz = Math.max(START, Math.min(konecT() + TPD, p)); ukazPoz(false); if (h) hraj(); }
/** Ruční otočení klikou: zahraje vše, co přejelo přes hvězdice, na obě strany. */
function rucne(mm) { const a = poz, b = Math.max(-TPD * 4, Math.min(konecT() + TPD * 3, poz + mm / 8 * TPD)); poz = b; const [x, y] = a < b ? [a, b] : [b, a]; for (let i = od(x); i < skl.d.length && skl.d[i][0] < y; i++) { const d = skl.d[i]; if (zazni(d)) uder(d); } if (Math.floor(a / 6) !== Math.floor(b / 6)) Z.cvak(); ukazPoz(true); }
function uder(d) { if (scena) scena.uder(rZ(d[1])); ed.zasvit(d); }
let casText = ''; const mmss = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function ukazPoz(sleduj) { if (scena) scena.poloha(poz / TPD * 8); ed.naPoz(poz, sleduj); const x = `${mmss(poz / rychlost())} / ${mmss(konecT() / rychlost())}`; if (x !== casText) $('#cas').textContent = casText = x; }
let jede = false, minule = 0; function smycka() { if (!jede) { jede = true; minule = performance.now(); requestAnimationFrame(snimek); } }
function snimek(n) {
  const dt = Math.min(.05, (n - minule) / 1000); minule = n;
  if (bezi) { const ted = hodiny(); while (segs.length > 1 && segs[1][0] <= ted) segs.shift(); const s = segs[0]; if (s && ted >= s[0]) { poz = s[1] + Math.min(ted - s[0], .02) * s[2]; ukazPoz(true); } while (ukaz.length && ukaz[0][0] <= ted) uder(ukaz.shift()[1]); if (hor.konec && ted >= hor.t) { bezi = false; clearInterval(casovac); tlHrat(); } }
  if (scena && pohled === 'strojek') scena.kresli(dt); if (bezi || (scena && scena.zije() && pohled === 'strojek')) requestAnimationFrame(snimek); else jede = false;
}
const tlHrat = () => { $('#tlHrat').firstChild.textContent = bezi ? '⏸ ' : '▶ '; $('#tlHrat span').textContent = t(bezi ? 'Zastavit' : 'Hrát'); };
const prepniHrani = () => { if (bezi) stop(); else hraj(); }; const rada = () => $('#rada').classList.add('pryc');

/* ---------- scéna a editor ---------- */
try { if (!window.THREE) throw new Error('chybí three'); scena = window.HRACI_SCENA.vytvor($('#scena'), { tahStart: () => { stop(); Z.start(); rada(); }, tahKlikou: mm => { rucne(mm); smycka(); }, tahKonec: () => {} }); } catch (e) { console.warn('3D nejde spustit:', e); $('#bezGl').hidden = false; $('#rada').hidden = true; $('#scena').hidden = true; }
if (scena) { $('#scena').addEventListener('pointermove', smycka); new ResizeObserver(() => { scena.rozmer(); smycka(); }).observe($('#jeviste')); }
const ed = window.HRACI_EDITOR.vytvor({ obal: $('#obalPasku'), paska: $('#paska'), platno: $('#platno'), skl: () => skl, zmen: zmenDirky, tukni: m => { if (!Z.start()) return; Z.hraj(m + H.strojek(skl.s).zneni, 0, pan(m)); if (scena) { scena.uder(rZ(m)); smycka(); } }, naTick: naPozici, hlas: x => { $('#hlaseni').textContent = x; }, t, locale });
ed.mrizka = nast.mrizka;
function obnov(novyStroj) {
  tiche = H.nemaDirky(skl.d); $('#hlavni').dataset.s = skl.s; $$('#druhy .tl').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === skl.s)); const na = $('#nazev'); if (document.activeElement !== na) na.value = skl.n; $('#autor').textContent = skl.a; $('#autor').hidden = !skl.a; $('#tempo').value = skl.t; $('#tempoH').textContent = skl.t; $('#tlZpet').disabled = !zpet.length; $('#tlZnovu').disabled = !znovu.length;
  const k = H.kontrola(skl); $('#uDelka').textContent = k.delkaMm >= 1000 ? cis(k.delkaMm / 1000, 2) + ' m' : cis(k.delkaMm / 10) + ' cm'; $('#uCas').textContent = `${mmss(k.sekund)} min`; $('#uDirek').textContent = cis(k.direk);
  const o = $('#kontrola'); o.textContent = ''; const kdeJe = tick => `${t('takt')} ${Math.max(1, Math.floor((tick / TPD - skl.p) / skl.m) + 1)}`;
  if (!skl.d.length) o.append(el('p', '', t('Pásek je prázdný. Klepněte do mřížky dole a vyražte první dírku.'))); else if (!k.tesne.length && k.akord <= 6) o.append(el('p', '', '✅ ' + t('Tenhle pásek strojek zahraje celý.')));
  if (k.tesne.length) { o.append(el('p', '', '⚠️ ' + t('Nezazní {n} dírek: tentýž tón je moc brzy po sobě.', { n: k.tesne.length }))); k.tesne.slice(0, 4).forEach(i => { const b = el('button', 'tl', `${H.nazev(skl.d[i][1])}, ${kdeJe(skl.d[i][0])}`); b.onclick = () => { naPozici(skl.d[i][0]); ed.naPoz(poz, true); }; o.append(b); }); const r = el('button', 'tl', '↔️ ' + t('Roztáhnout pásek 2×')); r.onclick = () => roztahni(2); const s = el('button', 'tl', '🩹 ' + t('Zalepit je')); s.onclick = () => zmenDirky(skl.d.filter((_, i) => !tiche.has(i))); o.append(r, s); }
  if (k.akord > 6) o.append(el('p', '', '⚠️ ' + t('{n} dírek najednou může papír zabrzdit ({kde}).', { n: k.akord, kde: kdeJe(k.kdeAkord) })));
  if (novyStroj) { ed.nove(); if (scena) scena.rozmer(); } else ed.rozmer(); if (scena) scena.nastav(skl); poz = Math.min(poz, konecT() + TPD); ukazPoz(false); if (pohled === 'vyroba') vyrobni(); smycka();
}
const roztahni = k => zmen({ ...skl, d: skl.d.map(([a, m]) => [Math.round(a * k), m]), k: Math.round(skl.k * k), t: Math.max(20, Math.min(600, Math.round(skl.t * k))), m: Math.max(1, Math.min(16, Math.round(skl.m * k))), p: skl.p * k });

/* ---------- nabídky ---------- */
const nab = $('#nabidka'); let nabKdo = null; const zavriNab = () => { if (!nabKdo) return; nab.hidden = true; nabKdo.setAttribute('aria-expanded', 'false'); nabKdo = null; };
function nabidka(tl, plneni) { if (nabKdo === tl) { zavriNab(); return; } zavriNab(); nabKdo = tl; tl.setAttribute('aria-expanded', 'true'); nab.textContent = ''; plneni(); nab.hidden = false; nab.scrollTop = 0; const r = tl.getBoundingClientRect(), pod = innerHeight - r.bottom - 8; nab.style.maxHeight = Math.max(pod, r.top - 8) > 200 ? Math.min(innerHeight * .75, Math.max(pod, r.top - 8)) + 'px' : ''; nab.style.top = (nab.offsetHeight <= pod || pod > r.top ? r.bottom + 4 : r.top - nab.offsetHeight - 4) + 'px'; nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px'; nab.querySelector('button,input,select')?.focus({ preventScroll: true }); }
const nadpis = x => nab.append(el('div', 'nadpis', x)), polozka = (x, f, pozn, stisk) => { const b = el('button', 'tl', x); if (pozn) b.append(el('small', '', pozn)); if (stisk != null) b.setAttribute('aria-pressed', stisk); b.onclick = () => { zavriNab(); f(); }; nab.append(b); return b; };
document.addEventListener('pointerdown', e => { if (nabKdo && !nab.contains(e.target) && !nabKdo.contains(e.target)) zavriNab(); }); document.addEventListener('keydown', e => { if (e.key === 'Escape' && nabKdo) { const k = nabKdo; zavriNab(); k.focus(); } }); addEventListener('resize', zavriNab);
$('#tlMelodie').onclick = e => nabidka(e.currentTarget, () => {
  polozka('📄 ' + t('Prázdný pásek'), () => otevri({ n: '', a: '', s: skl.s, t: 120, m: 4, p: 0, k: TPD * 32, d: [] }));
  if (moje.length) { nadpis(t('Moje skladby')); for (const s of moje) { const r = el('div', 'dvoj'), b = polozka(s.n || t('Bez názvu'), () => otevri(s), t(H.strojek(s.s).nazev)), x = el('button', 'tl smaz', '🗑️'); x.setAttribute('aria-label', t('Smazat {n}', { n: s.n || t('Bez názvu') })); x.onclick = async () => { zavriNab(); if (await Dialog.potvrd(t('Smazat skladbu „{n}“?', { n: s.n || t('Bez názvu') }))) { moje.splice(moje.indexOf(s), 1); zapis(); } }; r.append(b, x); nab.append(r); } }
  for (const s of ['15', '30']) { nadpis(t(H.strojek(s).nazev)); for (const z of M.filter(x => x.s === s)) polozka(t(z.n), () => otevri(vestavena(z.id)), t(z.a)); }
});
$('#tlUlozit').onclick = async () => { if (!skl.n.trim()) { const n = await Dialog.zeptej(t('Jak se skladba jmenuje?'), ''); if (!n || !n.trim()) return; zmen({ ...skl, n: n.trim().slice(0, 80) }); } const i = moje.findIndex(s => s.n === skl.n); if (i >= 0) { if (JSON.stringify(moje[i]) !== otisk() && !await Dialog.potvrd(t('Skladba „{n}“ už je uložená. Přepsat ji?', { n: skl.n }))) return; moje[i] = JSON.parse(otisk()); } else moje.unshift(JSON.parse(otisk())); if (zapis()) info(t('Uloženo. Najdete ji v nabídce Melodie.')); };
const jmeno = p => (skl.n || 'pasek').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50).toLowerCase() + p;
function stahni(data, n, typ) { const a = el('a'), u = URL.createObjectURL(new Blob([data], { type: typ })); a.href = u; a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
const maCo = () => { if (skl.d.length) return true; chyba(t('Pásek je zatím prázdný.')); return false; };
$('#tlSoubor').onclick = e => nabidka(e.currentTarget, () => {
  nadpis(t('Načíst')); polozka('📥 ' + t('Otevřít soubor'), () => $('#soubor').click(), t('MIDI nebo uložený pásek; jde ho i přetáhnout na stránku'));
  nadpis(t('Poslat a uložit')); polozka('🔗 ' + t('Kopírovat odkaz'), kopiruj, t('Celá skladba je v adrese, nic se nikam nenahrává'));
  polozka('🎧 ' + t('Zvuk WAV'), async () => { if (!maCo()) return; info(t('Počítám zvuk…')); try { const v = rychlost(), ud = skl.d.filter((_, i) => !(nast.verny && tiche.has(i))).map(([a, m]) => [a / v, m + H.strojek(skl.s).zneni, pan(m)]); stahni(await Z.doWav(ud), jmeno('.wav'), 'audio/wav'); } catch (x) { console.error(x); chyba(t('Zvuk se nepodařilo vytvořit.')); } });
  polozka('🎹 ' + t('MIDI'), () => { if (maCo()) stahni(H.doMidi(skl), jmeno('.mid'), 'audio/midi'); }); polozka('💾 ' + t('Soubor s páskem'), () => stahni(JSON.stringify({ hraciStrojek: 1, ...skl }), jmeno('.json'), 'application/json'));
});
async function kopiruj() { if (!maCo()) return; const o = `${location.origin}${location.pathname}#p=${H.zakoduj(skl)}`; try { await navigator.clipboard.writeText(o); info(t('Odkaz je zkopírovaný.')); } catch { await Dialog.zeptej(t('Zkopírujte odkaz:'), o); } }
$('#tlNastavit').onclick = e => nabidka(e.currentTarget, () => {
  nadpis(t('Kde strojek hraje')); for (const k in Z.SKRINE) polozka(t(Z.SKRINE[k]), () => { nast.skrin = k; Z.nastav({ skrin: k }); uloz(); }, null, nast.skrin === k); nadpis(t('Zvuk')); { const l = el('label', 'pole'), i = el('input'); i.type = 'range'; i.min = 0; i.max = 1; i.step = .05; i.value = nast.hlas; i.id = 'hlas'; i.oninput = () => { nast.hlas = +i.value; Z.nastav({ hlas: nast.hlas }); uloz(); }; l.append(el('span', '', t('Hlasitost')), i); nab.append(l); }
  const z = (k, x, f) => { const l = el('label', 'zaskrt'), i = el('input'); i.type = 'checkbox'; i.checked = nast[k]; i.dataset.k = k; i.onchange = () => { nast[k] = i.checked; if (f) f(); uloz(); }; l.append(i, el('span', '', t(x))); nab.append(l); }; z('chod', 'Tiché cvakání mechaniky', () => Z.nastav({ chod: nast.chod })); nadpis(t('Chování')); z('pero', 'Na pérko: postupně zpomaluje, až se zastaví'); z('verny', 'Příliš blízké dírky mlčí jako u skutečného strojku');
});
$('#tlUpravy').onclick = e => nabidka(e.currentTarget, () => {
  const vse = f => () => zmen({ ...skl, d: f(skl.d) }); nadpis(t('Celý pásek')); polozka('⬆️ ' + t('O řadu výš'), () => radky(1)); polozka('⬇️ ' + t('O řadu níž'), () => radky(-1)); polozka('🙃 ' + t('Vzhůru nohama'), vse(d => H.zrcadli(d, skl.s)), t('Vysoké tóny si vymění místo s hlubokými')); polozka('⏪ ' + t('Pozpátku'), vse(H.pozpatku));
  polozka('↔️ ' + t('Roztáhnout pásek 2×'), () => roztahni(2), t('Stejná rychlost, delší papír')); polozka('↕️ ' + t('Zkrátit pásek na polovinu'), () => roztahni(.5)); polozka('🎼 ' + t('Dob v taktu: {n}', { n: skl.m }), async () => { const n = await Dialog.zeptej(t('Kolik dob má takt? (1 až 16)'), String(skl.m)); if (n == null) return; const c = Math.round(+n); if (c >= 1 && c <= 16) zmen({ ...skl, m: c }); else chyba(t('Zadejte číslo od 1 do 16.')); });
  nadpis(t('Výběr')); polozka('⬚ ' + t('Vybrat všechno'), ed.vse, 'Ctrl+A'); if (ed.vyber.size) { polozka('📋 ' + t('Zopakovat výběr za ním'), () => { const v = skl.d.filter(d => ed.vyber.has(d[0] + '|' + d[1])); ed.kopiruj(); const b = skl.m * TPD, a = v[0][0], z = v[v.length - 1][0]; ed.vloz(Math.floor(a / TPD) * TPD + Math.ceil((z - Math.floor(a / TPD) * TPD + 1) / b) * b); }); polozka('🗑️ ' + t('Smazat výběr'), ed.smaz, 'Delete'); }
});
function radky(n) { const d = H.posunRadky(skl.d, skl.s, n); if (d.length < skl.d.length) { info(t('Dál to nejde, krajní řada už je plná.')); return; } zmen({ ...skl, d }); }

/* ---------- ovládací prvky ---------- */
$('#tlHrat').onclick = prepniHrani; $('#tlZacatek').onclick = () => { naPozici(START); $('#obalPasku').scrollLeft = 0; };
const dokola = () => $('#tlDokola').setAttribute('aria-pressed', nast.dokola); $('#tlDokola').onclick = () => { nast.dokola = !nast.dokola; dokola(); uloz(); }; dokola();
$('#tempo').oninput = e => { const v = +e.target.value; zmen({ ...skl, t: v }, 'tempo'); }; $('#nazev').oninput = e => zmen({ ...skl, n: e.target.value.slice(0, 80) }, 'nazev'); $('#nazev').onblur = () => { zpet.slouc = null; };
$('#tlZpet').onclick = () => krok(zpet, znovu); $('#tlZnovu').onclick = () => krok(znovu, zpet); $('#tlPribliz').onclick = () => ed.lupa(1.3); $('#tlOddal').onclick = () => ed.lupa(1 / 1.3);
$('#mrizka').value = nast.mrizka; $('#mrizka').onchange = e => { nast.mrizka = ed.mrizka = +e.target.value; ed.kresli(); uloz(); };
const rezim = r => { ed.rezim = r; $('#hlavni').dataset.rezim = r; $$('[data-rezim].tl').forEach(b => b.setAttribute('aria-pressed', b.dataset.rezim === r)); if (r === 'dirky') { ed.vyber.clear(); ed.kresli(); } }; $$('[data-rezim].tl').forEach(b => { b.onclick = () => rezim(b.dataset.rezim); }); rezim('dirky');
$$('#druhy .tl').forEach(b => { b.onclick = () => { const s = b.dataset.s; if (s === skl.s) return; stop(); const r = H.dopasuj(skl.d, s); zmen({ ...skl, s, d: r.d }); if (r.chybi) info(t('{n} tónů tenhle strojek nemá, vynechal je. Vrátit to jde tlačítkem Zpět.', { n: r.chybi })); else if (r.preneseno) info(t('{n} tónů se přesunulo o oktávu, aby se do strojku vešly.', { n: r.preneseno })); }; });
document.addEventListener('keydown', e => { if (e.defaultPrevented || document.querySelector('dialog[open]')) return; const p = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox'; if (p) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (c && k === 'z' && !e.shiftKey) { e.preventDefault(); krok(zpet, znovu); } else if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); krok(znovu, zpet); } else if (e.key === ' ' && pohled === 'strojek' && e.target.tagName !== 'BUTTON') { e.preventDefault(); prepniHrani(); } });
function prepniPohled(p) { pohled = p; $('#hlavni').dataset.pohled = p; $$('#pohledy .tl').forEach(b => b.setAttribute('aria-pressed', b.dataset.pohled === p)); $('#poStrojek').hidden = p !== 'strojek'; $('#poVyroba').hidden = p !== 'vyroba'; $('#clanek').hidden = p !== 'clanek'; if (p !== 'strojek') stop(); if (p === 'vyroba') { miry(); vyrobni(); } if (p === 'strojek') { ed.rozmer(); if (scena) scena.rozmer(); smycka(); } }
$$('#pohledy .tl').forEach(b => { b.onclick = () => prepniPohled(b.dataset.pohled); });

/* ---------- výroba pásku ---------- */
const MIRY = [['sirka', 'Šířka', 20, 150, .5], ['roztec', 'Mezi řadami', 1, 6, .05], ['okraj', 'Kraj ke krajní řadě', 2, 30, .1], ['dira', 'Průměr dírky', 1, 5, .1], ['doba', 'Délka doby', 4, 30, .5], ['presah', 'Přesah k lepení', 4, 30, 1], ['zavod', 'Volný začátek', 15, 200, 5], ['dobeh', 'Volný konec', 5, 200, 5]];
const volbyV = () => { const o = V.vychozi(skl.s), u = vyr[skl.s] || {}; for (const [k, , a, b] of MIRY) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k]; o.format = $('#vyFormat').value; o.basDole = $('#vyBas').checked; o.mrizka = $('#vyMrizka').checked; o.nazvy = $('#vyNazvy').checked; o.krizky = $('#vyKrizky').checked; return o; };
function miry() { const o = $('#vyMiry'), h = volbyV(); o.textContent = ''; for (const [k, n, a, b, s] of MIRY) { const l = el('label', 'pole'), i = el('input', 'vstup'); i.type = 'number'; i.min = a; i.max = b; i.step = s; i.value = h[k]; i.id = 'vm_' + k; i.oninput = () => { const x = parseFloat(i.value); const ok = x >= a && x <= b; i.setAttribute('aria-invalid', !ok); if (!ok) return; (vyr[skl.s] = vyr[skl.s] || {})[k] = x; uloz(); vyrobni(); }; l.append(el('span', '', t(n)), i); o.append(l); } }
let vy = null; function vyrobni() {
  const co = $('#vyCo').value, s = co === 'zkouska' ? { ...V.zkusebni(skl.s), n: t('Zkušební pásek') } : co === 'prazdny' ? { ...skl, n: '', d: [], k: 30 * TPD } : skl, o = volbyV(), n = $('#vyNahled'), radku = H.strojek(skl.s).tony.length, vejde = o.okraj * 2 + (radku - 1) * o.roztec; vy = V.pasek(s, o); n.textContent = '';
  const papiru = vy.archy.length, B = [t('Pásek dlouhý {d} cm.', { d: cis(vy.delka / 10, 1) })]; if (o.format !== 'role') B.push(vy.kusu > 1 ? t('Kusů ke slepení: {k}, listů papíru: {a}.', { k: vy.kusu, a: papiru }) : t('Vejde se na jeden list.')); if (Math.abs(vejde - o.sirka) > .6) B.push('⚠️ ' + t('Řady s okraji dávají {x} mm, šířka je {y} mm. Zkontrolujte rozměry.', { x: cis(vejde, 1), y: cis(o.sirka, 1) })); const tesne = H.kontrola(s, o.doba).tesne.length; if (tesne) B.push('⚠️ ' + t('Dírek, které asi nezazní: {n}.', { n: tesne })); $('#vySouhrn').textContent = B.join(' ');
  vy.archy.slice(0, 12).forEach(a => { const d = el('div', o.format === 'role' ? 'role' : ''); d.innerHTML = P.svg(a, { papir: '#ffffff' }); n.append(d); });
}
for (const i of ['vyCo', 'vyFormat', 'vyBas', 'vyMrizka', 'vyNazvy', 'vyKrizky']) $('#' + i).onchange = vyrobni; $('#vyBeznne').onclick = () => { delete vyr[skl.s]; uloz(); miry(); vyrobni(); };
const skript = u => new Promise((ok, ne) => { const s = el('script'); s.src = u; s.onload = ok; s.onerror = () => ne(new Error(u)); document.head.append(s); }), rezJen = a => ({ ...a, prvky: a.prvky });
$('#vyPdf').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { if (!window.jspdf) await skript('lib/jspdf.umd.min.js'); if (!(window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf'])) await skript('stitky_panely/fonty/LiberationSans-Regular.ttf.js'); stahni(P.pdf(window.jspdf.jsPDF, vy.archy, { pismo: window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf'] }).output('blob'), jmeno('_pasek.pdf'), 'application/pdf'); } catch (x) { console.error(x); chyba(t('PDF se nepodařilo vytvořit.')); } b.disabled = false; };
$('#vyTisk').onclick = () => P.tiskni(vy.archy, skl.n || t('Pásek')); $('#vySvg').onclick = () => vy.archy.forEach((a, i) => stahni(P.svg(rezJen(a), { vzhled: 'plotr' }), jmeno(`_pasek${vy.archy.length > 1 ? '_' + (i + 1) : ''}.svg`), 'image/svg+xml')); $('#vyDxf').onclick = () => stahni(P.dxf(vy.archy), jmeno('_pasek.dxf'), 'application/dxf');

/* ---------- vzkaz ---------- */
const dv = $('#dlgVzkaz'), vzk = () => H.vzkaz($('#vzText').value.trim(), { s: skl.s, sklon: +$('#vzSklon').value });
function vzNahled() { const c = $('#vzNahled'), r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), v = vzk(), T = H.strojek(skl.s).tony, g = c.getContext('2d'); c.width = r.width * d; c.height = r.height * d; g.scale(d, d); const n = T.length, k = Math.min((r.height - 16) / (n - 1), (r.width - 24) / Math.max(1, v.konec / TPD * 4)), y0 = (r.height + (n - 1) * k) / 2, x0 = Math.max(12, (r.width - v.konec / TPD * 4 * k) / 2); g.strokeStyle = 'rgba(110,70,30,.25)'; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(0, y0 - i * k); g.lineTo(r.width, y0 - i * k); g.stroke(); } g.fillStyle = '#33200f'; for (const [a, m] of v.d) { g.beginPath(); g.arc(x0 + a / TPD * 4 * k, y0 - T.indexOf(m) * k, Math.max(1.2, k * .52), 0, 7); g.fill(); }
  $('#vzPozn').textContent = (v.neznama.length ? t('Tyto znaky neumím a vynechám je: {z}', { z: [...new Set(v.neznama)].join(' ') }) + ' ' : '') + (v.d.length ? t('Pásek bude dlouhý {d} cm.', { d: cis(v.konec / TPD * .8) }) : ''); $('#vzPoslech').disabled = $('#vzNovy').disabled = $('#vzPripojit').disabled = !v.d.length; }
const vzSkl = () => { const v = vzk(); return { n: $('#vzText').value.trim(), a: '', s: skl.s, t: 150, m: 4, p: 0, k: Math.ceil(v.konec / TPD / 4) * 4 * TPD, d: v.d }; };
$('#vzText').value = t('Miluji tě ♥'); $('#tlVzkaz').onclick = () => { stop(); dv.showModal(); vzNahled(); $('#vzText').select(); }; $('#vzText').oninput = $('#vzSklon').oninput = vzNahled;
$('#vzPoslech').onclick = () => { if (!Z.start()) return; Z.ticho(); const c = Z.cas() + .08; for (const [a, m] of vzk().d) Z.hraj(m + H.strojek(skl.s).zneni, c + a / TPD * .4, pan(m), .8); }; dv.addEventListener('close', () => Z.ticho());
$('#vzNovy').onclick = () => { dv.close(); otevri(vzSkl()); }; $('#vzPripojit').onclick = () => { dv.close(); const z = konecT() + skl.m * TPD, v = vzk(); zmenDirky(H.serad([...skl.d, ...v.d.map(([a, m]) => [a + z, m])])); naPozici(z - TPD); ed.naPoz(poz, true); };

/* ---------- soubory a MIDI ---------- */
const dm = $('#dlgMidi'); let mid = null, midJm = '', midV = null;
function midi() { const v = [...$('#miStopy').querySelectorAll('input:checked')].map(i => +i.value); midV = v.length ? H.zMidi(mid, v, { s: $('#miStroj').value, krat: +$('#miKrat').value, soused: $('#miSoused').checked, nazev: midJm }) : null; const o = $('#miVysledek'); $('#miPouzit').disabled = !midV || !midV.skl.d.length; if (!midV) { o.textContent = t('Vyberte aspoň jednu stopu.'); return; } const k = H.kontrola(midV.skl); o.textContent = [t('Pásek {d} cm, dírek {n}.', { d: cis(k.delkaMm / 10), n: cis(k.direk) }), midV.posun ? t('Transpozice {p} půltónů.', { p: (midV.posun > 0 ? '+' : '−') + Math.abs(midV.posun) }) : '', midV.chybi ? t($('#miSoused').checked ? 'Nahrazených tónů: {n}.' : 'Vynechaných tónů: {n}.', { n: midV.chybi }) : t('Strojek má všechny tóny.'), midV.tesne ? t('Dírek, které asi nezazní: {n}.', { n: midV.tesne }) : ''].filter(Boolean).join(' '); }
async function nacti(f) {
  if (!f) return; if (f.size > 5e6) { chyba(t('Soubor je moc velký.')); return; } const b = await f.arrayBuffer(), z = new Uint8Array(b);
  if (z[0] === 0x4d && z[1] === 0x54) { try { mid = H.ctiMidi(b); } catch (e) { console.warn(e); chyba(t('Soubor MIDI se nepodařilo přečíst, asi je poškozený.')); return; } if (!mid.stopy.length) { chyba(t('V souboru nejsou žádné noty.')); return; } stop(); midJm = f.name.replace(/\.\w+$/, '').replace(/_/g, ' ').slice(0, 80); const o = $('#miStopy'); o.textContent = ''; const melod = mid.stopy.filter(s => s.kanal !== 10); mid.stopy.forEach((s, i) => { const l = el('label', 'zaskrt'), c = el('input'); c.type = 'checkbox'; c.value = i; c.checked = s.kanal !== 10 && melod.indexOf(s) < 2; c.onchange = midi; const p = s.noty.map(n => n[1]); l.append(c, el('span', '', `${s.nazev || t('Stopa {n}', { n: i + 1 })} · ${t('not: {n}', { n: s.noty.length })} · ${s.kanal === 10 ? t('bicí') : `${H.nazev(Math.min(...p))}–${H.nazev(Math.max(...p))}`}`)); o.append(l); }); $('#miStroj').value = skl.s; dm.showModal(); midi(); return; }
  let s = null; try { s = H.uprav(JSON.parse(new TextDecoder().decode(z))); } catch { /* není to JSON */ } if (s) otevri(s); else chyba(t('Tohle není soubor MIDI ani uložený pásek.'));
}
for (const i of ['miStroj', 'miKrat', 'miSoused']) $('#' + i).onchange = midi; $('#miPouzit').onclick = () => { dm.close(); otevri(midV.skl); }; $('#soubor').onchange = e => { nacti(e.target.files[0]); e.target.value = ''; };
document.addEventListener('dragover', e => { if ([...(e.dataTransfer || {}).types || []].includes('Files')) e.preventDefault(); }); document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); nacti(e.dataTransfer.files[0]); } });
$$('dialog [data-zavri]').forEach(b => { b.onclick = () => b.closest('dialog').close(); }); $$('dialog').forEach(d => d.addEventListener('pointerdown', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }));
addEventListener('hashchange', () => { const m = /[#&]p=([\w-]+)/.exec(location.hash); if (m) try { const s = H.dekoduj(m[1]); if (s) otevri(s); } catch { chyba(t('Odkaz se skladbou je neúplný.')); } });

/* ---------- start ---------- */
Z.nastav({ skrin: nast.skrin, hlas: nast.hlas, chod: nast.chod }); prepniPohled('strojek'); obnov(true); if (zOdkazu) $('#rada').textContent = t('Někdo vám poslal melodii. Zatočte klikou, nebo stiskněte Hrát.');
/* ozdobné písmo na papíře a štítku: slib document.fonts.load ve Firefoxu nemusí doběhnout, proto se měří šířka na plátně */
if (scena) { const g = document.createElement('canvas').getContext('2d'), sir = () => { g.font = "40px 'Hraci Pismo',monospace"; return g.measureText('Hrací mmm').width; }, w0 = (() => { g.font = '40px monospace'; return g.measureText('Hrací mmm').width; })(); try { document.fonts.load("40px 'Hraci Pismo'", 'Hrací').catch(() => {}); } catch { /* bez písma */ } let k = 0; const c = setInterval(() => { if (Math.abs(sir() - w0) > 1 || ++k > 40) { clearInterval(c); scena.prekresli(); smycka(); } }, 100); }
window.HRACI_UI = { get skl() { return skl; }, get poz() { return poz; }, get bezi() { return bezi; }, get scena() { return scena; }, get ed() { return ed; }, get hodP() { return hodP; }, get vy() { return vy; }, otevri, nacti, vestavena, naPozici, nast };
})();
