/* Oko – 2D vodorovný řez z profilů jádra a dvě scény nad ním:
 *   Optika – paprsky světla, dioptrické vady, zaostřování, věk, brýle a kontaktní čočky
 *   Voda   – proudění komorové vody, nitrooční tlak a jeho vliv na zrakový nerv
 * Souřadnice optiky: x = vzdálenost od vrcholu rohovky směrem do oka (mm), y = výška nad osou; nos je dole.
 */
(function (root) {
'use strict';
const J = root.OKO_JADRO, POM = root.OKO_POM, h = POM.h, T = POM.T;

const BARVY = {
  sklivec: '#dcebf7', predni_komora: '#c6e4fa', zadni_komora: '#b5dbf8', belima: '#ece5d6', cevnatka: '#8c2f2c', sitnice: '#f0ad5c',
  rasnate: '#b0604b', duhovka: '#6b4424', rohovka: '#a9d8ee', cocka: '#f8eaa2', cocka_jadro: '#f0d57a', trabekula: '#d7c09c', schlemm: '#34457c', spojivka: '#f3bdb4'
};
const PORADI = ['sklivec', 'predni_komora', 'zadni_komora', 'belima', 'cevnatka', 'sitnice', 'rasnate', 'duhovka', 'rohovka', 'spojivka', 'cocka', 'cocka_jadro', 'trabekula', 'schlemm'];

/* Nakreslí řez okem. tr(x, y) → [px, py]; vynech = množina částí, které se nekreslí. */
function kresliRez(ctx, tr, P, volby) {
  volby = volby || {};
  const { profily: pr, odvozene: o, zavesy } = J.profily(P), vr = o.vrchol;
  const cesta = (body, strana) => {
    body.forEach((b, i) => { const p = tr(vr - b[1], strana * b[0]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
  };
  // zrakový nerv (nos je dole): vychází z terče šikmo dozadu
  const t = J.smerTerce(), uh = Math.atan2(t[0], -t[2]), k = o.k, c = Math.cos(uh), s = Math.sin(uh);
  const bodN = (r, bok) => { const x = (r * c) * k - bok * s, y = r * s + bok * c; return tr(vr + x, y); };   // r od středu oka, bok kolmo
  for (const id of PORADI) {
    if (volby.vynech && volby.vynech.has(id)) continue;
    const b = pr[id].body, naOse = b.some(q => q[0] < 1e-6);
    ctx.beginPath();
    if (naOse) { cesta(b, -1); cesta(b.slice().reverse(), 1); ctx.closePath(); }
    else { cesta(b, -1); ctx.closePath(); cesta(b, 1); ctx.closePath(); }
    ctx.fillStyle = volby.barvy && volby.barvy[id] || BARVY[id];
    ctx.globalAlpha = id === 'sklivec' || id.endsWith('komora') ? 0.85 : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (id === 'sitnice') {
      // nerv prochází stěnou oka
      ctx.beginPath();
      [[10.25, -0.85], [12.1, -0.95], [13.4, -1.75], [30, -1.9], [30, 1.9], [13.4, 1.75], [12.1, 0.95], [10.25, 0.85]].forEach((q, i) => { const p = bodN(q[0], q[1]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.closePath(); ctx.fillStyle = '#f2dea0'; ctx.fill();
      ctx.strokeStyle = '#c8402f'; ctx.lineWidth = 1.2; ctx.beginPath(); let p = bodN(10.3, 0.12); ctx.moveTo(p[0], p[1]); p = bodN(30, 0.12); ctx.lineTo(p[0], p[1]); ctx.stroke();
      ctx.strokeStyle = '#4a55a8'; ctx.beginPath(); p = bodN(10.3, -0.15); ctx.moveTo(p[0], p[1]); p = bodN(30, -0.15); ctx.lineTo(p[0], p[1]); ctx.stroke();
    }
  }
  // závěsný aparát
  ctx.strokeStyle = 'rgba(120,110,90,.75)'; ctx.lineWidth = 0.8;
  for (const strana of [-1, 1]) for (const z of zavesy) {
    const a = tr(vr - z[0][1], strana * z[0][0]), b = tr(vr - z[1][1], strana * z[1][0]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  return { o, pr, bodN };
}

function stitek(ctx, text, x, y, zarovnani, barvaTextu) {
  ctx.font = '600 12px system-ui, sans-serif';
  const sir = ctx.measureText(text).width + 10, lx = zarovnani === 'stred' ? x - sir / 2 : zarovnani === 'vpravo' ? x - sir : x;
  ctx.fillStyle = 'rgba(18,20,26,.74)'; ctx.beginPath(); ctx.roundRect(lx, y - 10, sir, 20, 5); ctx.fill();
  ctx.fillStyle = barvaTextu || '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(text, lx + 5, y + 1);
}

/* ============================== OPTIKA ============================== */

const VZDALENOSTI = [[0, 'v dálce'], [1 / 6, '6 m'], [0.5, '2 m'], [1, '1 m'], [1.5, '67 cm'], [2, '50 cm'], [2.5, '40 cm'], [3, '33 cm'], [4, '25 cm'], [5, '20 cm'], [6.67, '15 cm'], [10, '10 cm']];
const SNELLEN = [[0.95, '6/6'], [0.75, '6/7,5'], [0.58, '6/9'], [0.42, '6/12'], [0.29, '6/18'], [0.21, '6/24'], [0.14, '6/36'], [0.08, '6/60']];
const dio = x => (x > 0.005 ? '+' : x < -0.005 ? '−' : '±') + POM.cislo(Math.abs(Math.round(x * 4) / 4), 2) + ' D';

class Optika {
  constructor(v) {
    this.naZmenu = v.naZmenu || (() => {});
    this.st = { vada: 0, astigmatismus: 0, vzdalenost: 0, vek: 25, sama: true, akomodace: 0, korekce: 'zadna', bryle: 0, zornice: 4, cocka: 'vlastni' };
    this.pl = POM.platno(v.jeviste, () => this.kresli());
  }

  /* Vše spočítané z nastavení: soustava(y), akomodace, rozostření… */
  vypocet() {
    const s = this.st, V = VZDALENOSTI[s.vzdalenost][0];
    const osa = J.osaProRefrakci(s.vada), umela = s.cocka === 'umela';
    const volby = { cocka: s.cocka };
    if (umela) volby.iol = J.iolPro({ osa: 0 });                          // čočka spočítaná pro průměrné oko; délková vada zůstává
    if (s.korekce === 'bryle') volby.bryle = s.bryle; else if (s.korekce === 'kontaktni') volby.kontaktni = s.bryle;
    const P0 = { osa, akomodace: 0, zornice: s.zornice };
    const K = J.refrakce(J.soustava(P0, Object.assign({}, volby, { bryle: 0, kontaktni: 0 })));   // vada samotného oka v rovině rohovky
    const Kkor = J.refrakce(J.soustava(P0, volby));                        // s korekcí (v rovině první plochy)
    const sire = umela ? 0 : J.sireAkomodace(s.vek);
    const potreba = Kkor + V;                                              // kolik musí čočka přidat
    let pouzito = umela ? 0 : s.sama ? Math.max(0, Math.min(sire, potreba)) : Math.min(sire, J.akomodaceD({ osa, akomodace: s.akomodace }));
    const a = umela ? 0 : s.sama ? J.akomodaceProD(pouzito, { osa }) : Math.min(s.akomodace, J.akomodaceProD(sire, { osa }));
    if (!s.sama && !umela) pouzito = J.akomodaceD({ osa, akomodace: a });
    const P = { osa, akomodace: a, zornice: s.zornice };
    const so = J.soustava(P, volby);
    const rozostreni = potreba - pouzito;                                  // > 0: ohnisko za sítnicí, < 0: před sítnicí
    let so2 = null;
    if (s.astigmatismus > 0.01) so2 = J.soustava(P, Object.assign({}, volby, { rohovkaR: J.rohovkaProRefrakci(K - s.astigmatismus, { osa }) }));
    return { V, osa, K, Kkor, sire, potreba, pouzito, a, P, so, so2, rozostreni, volby, umela };
  }

  nastav(z) {
    z = z || {};
    const s = this.st;
    Object.assign(s, { vada: 0, astigmatismus: 0, vzdalenost: 0, vek: 25, sama: true, akomodace: 0, korekce: 'zadna', bryle: 0, zornice: 4, cocka: 'vlastni' });
    for (const k of ['vada', 'astigmatismus', 'vzdalenost', 'vek', 'sama', 'zornice', 'cocka']) if (z[k] != null) s[k] = z[k];
    if (z.bryle) { s.korekce = 'bryle'; s.bryle = z.bryle; }
    if (s.cocka === 'umela') s.vek = Math.max(s.vek, 70);
    if (this._ovl) this._ovl();
    this.pl.prekresli(); this.naZmenu({});
  }

  ovladani(lista, spodek) {
    const s = this.st;
    const zmena = () => { this.pl.prekresli(); this.naZmenu({}); };
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      POM.pripoj(lista, h('span', { class: 'nadpis', text: 'Zaostřování oka' }),
        POM.prepinac([['zadna', 'Bez korekce'], ['bryle', 'Brýle'], ['kontaktni', 'Kontaktní čočky']], s.korekce, id => { s.korekce = id; if (id !== 'zadna' && !s.bryle) s.bryle = this.doporuceni(id); stavej(); zmena(); }, 'Korekce'),
        s.korekce !== 'zadna' ? h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '🎯 Správné dioptrie', title: 'Nastaví sílu, která vadu do dálky přesně vyrovná', onclick: () => { s.bryle = this.doporuceni(s.korekce); stavej(); zmena(); } }) : null,
        h('span', { class: 'mezera' }),
        h('button', { type: 'button', class: 'tl tl-maly', title: 'Astigmatismus, zornice, umělá čočka', 'aria-haspopup': 'true', onclick: e => POM.otevriNabidku(e.currentTarget, n => {
          n.append(h('h3', { text: 'Další nastavení' }),
            h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Astigmatismus', od: 0, do: 4, krok: 0.25, hodnota: s.astigmatismus, format: x => x ? POM.cislo(x, 2) + ' D' : T('žádný'), naZmenu: x => { s.astigmatismus = x; zmena(); } })),
            h('div', { class: 'radek' }, POM.posuvnik({ nazev: 'Zornice', od: 2, do: 7, krok: 0.1, hodnota: s.zornice, format: x => POM.cislo(x, 1) + ' mm', naZmenu: x => { s.zornice = x; zmena(); } })),
            h('p', { class: 'pozn', text: 'Úzká zornice zmenšuje rozmazání – proto při mhouření vidíme ostřeji.' }),
            h('h3', { text: 'Čočka' }),
            h('div', { class: 'tlacitka' }, POM.prepinac([['vlastni', 'Vlastní'], ['umela', 'Umělá (po operaci zákalu)']], s.cocka, id => { s.cocka = id; if (id === 'umela') s.vek = Math.max(s.vek, 70); POM.zavriNabidku(); stavej(); zmena(); }, 'Čočka')),
            h('h3', { text: 'Zaostřování' }),
            h('div', { class: 'radek' }, h('label', null, h('input', { type: 'checkbox', checked: s.sama, onchange: e => { s.sama = e.target.checked; POM.zavriNabidku(); stavej(); zmena(); } }), h('span', { text: 'Oko zaostřuje samo' }))));
        }) }, h('span', { class: 'iko', text: '⚙️' }), h('span', { text: 'Další' }), h('span', { class: 'sipka', text: '▾' })));
      spodek.append(
        POM.posuvnik({ nazev: 'Vada oka', od: -10, do: 8, krok: 0.25, hodnota: s.vada, format: x => Math.abs(x) < 0.01 ? T('žádná') : dio(x), naZmenu: x => { s.vada = x; zmena(); } }),
        POM.posuvnik({ nazev: 'Předmět', od: 0, do: VZDALENOSTI.length - 1, krok: 1, hodnota: s.vzdalenost, format: x => T(VZDALENOSTI[x][1]), naZmenu: x => { s.vzdalenost = x; zmena(); } }),
        POM.posuvnik({ nazev: 'Věk', od: 8, do: 80, krok: 1, hodnota: s.vek, format: x => T('{n} let', { n: x }), naZmenu: x => { s.vek = x; zmena(); } }));
      if (s.korekce !== 'zadna') spodek.append(POM.posuvnik({ nazev: s.korekce === 'bryle' ? 'Brýle' : 'Kontaktní čočka', od: -12, do: 10, krok: 0.25, hodnota: s.bryle, format: dio, naZmenu: x => { s.bryle = x; zmena(); } }));
      if (!s.sama && s.cocka !== 'umela') spodek.append(POM.posuvnik({ nazev: 'Zaostření čočky', od: 0, do: 1, krok: 0.01, hodnota: s.akomodace, format: x => '+' + POM.cislo(J.akomodaceD({ akomodace: x }), 1) + ' D', naZmenu: x => { s.akomodace = x; zmena(); } }));
    };
    this._ovl = stavej;
    stavej();
  }

  doporuceni(druh) {
    const osa = J.osaProRefrakci(this.st.vada), vol = { cocka: this.st.cocka };
    if (this.st.cocka === 'umela') vol.iol = J.iolPro({ osa: 0 });
    const K = J.refrakce(J.soustava({ osa }, vol));
    return Math.round((druh === 'bryle' ? J.brylePro(K) : K) * 4) / 4;
  }

  info(el) {
    const v = this.vypocet(), s = this.st;
    el.textContent = '';
    const r = v.rozostreni, ostre = Math.abs(r) < 0.2;
    const ost = J.ostrostPriRozostreni(Math.abs(r) * s.zornice / 4 + s.astigmatismus * 0.5);
    const sn = (SNELLEN.find(q => ost >= q[0]) || [0, T('horší než 6/60')])[1];
    let veta;
    if (ostre && s.astigmatismus < 0.3) veta = 'Paprsky se sbíhají přesně na sítnici – oko vidí předmět ostře.';
    else if (s.astigmatismus >= 0.3 && ostre) veta = 'Svislý a vodorovný řez okem zaostří do různé hloubky. Na sítnici nikdy nevznikne ostrý bod, jen krátká čárka – obraz je roztažený.';
    else if (r < 0) veta = 'Paprsky se sbíhají už před sítnicí a na ni dopadnou rozbíhavě – místo bodu vznikne rozmazaný kroužek. Tak vidí krátkozraké oko do dálky. Pomůže rozptylka (minusové dioptrie).';
    else if (v.umela) veta = 'Umělá čočka se neumí vyklenout, proto oko po operaci šedého zákalu na blízko nezaostří. Ohnisko je za sítnicí; pomohou brýle na čtení.';
    else if (v.pouzito >= v.sire - 0.05) veta = 'Čočka už je vyklenutá, jak nejvíc ve svém věku dokáže, a přesto by obraz vznikl až za sítnicí. Na sítnici dopadne rozmazaný kroužek. Pomůže spojka (plusové dioptrie).';
    else veta = 'Ohnisko je za sítnicí. Zapněte samočinné zaostřování nebo přidejte zaostření čočky.';
    el.append(h('h3', { text: ostre && s.astigmatismus < 0.3 ? '✅ Ostrý obraz' : '🌫️ Rozmazaný obraz' }), h('p', { text: veta }));
    const radky = [
      ['Vada oka', Math.abs(s.vada) < 0.01 ? T('žádná (emetropie)') : dio(s.vada) + ' – ' + T(s.vada < 0 ? 'krátkozrakost' : 'dalekozrakost')],
      ['Délka oka', Math.abs(v.osa) < 0.01 ? T('průměrná') : T(v.osa > 0 ? 'o {n} mm delší' : 'o {n} mm kratší', { n: POM.cislo(Math.abs(v.osa), 1) })],
      ['Čočka přidává', v.umela ? T('nic – umělá čočka nezaostřuje') : T('{a} z {b} D možných', { a: '+' + POM.cislo(v.pouzito, 1), b: POM.cislo(v.sire, 1) })],
      ['Nejbližší ostrý bod', (() => { const m = v.sire - v.Kkor; return m <= 0.05 ? T('žádný – neostře vždy') : m > 20 ? '5 cm' : POM.cislo(100 / m, 0) + ' cm'; })()],
      v.Kkor < -0.2 ? ['Nejvzdálenější ostrý bod', v.Kkor < -0.95 ? POM.cislo(-100 / v.Kkor, 0) + ' cm' : POM.cislo(-1 / v.Kkor, 1) + ' m'] : null,
      ['Rozostření', ostre ? '0 D' : POM.cislo(Math.abs(r), 2) + ' D ' + T(r < 0 ? 'před sítnicí' : 'za sítnicí')],
      ['Zraková ostrost asi', sn]
    ];
    if (s.korekce === 'zadna' && Math.abs(v.K) > 0.2) radky.push(['Brýle na dálku', dio(J.brylePro(v.K))]);
    el.append(h('dl', { class: 'hodnoty' }, radky.filter(Boolean).flatMap(q => [h('dt', { text: q[0] }), h('dd', { text: q[1] })])));
    if (v.pouzito > 0.3 && Math.abs(s.vada) > 0.4 && s.vada > 0 && ostre && s.korekce === 'zadna') el.append(h('p', { class: 'pozn', text: 'Dalekozraké oko tu vidí ostře jen díky tomu, že čočka neustále pracuje – i při pohledu do dálky. To unavuje. Zkuste přidat věk.' }));
  }

  kresli() {
    const { ctx, w, h: vy } = this.pl;
    if (!w) return;
    ctx.clearRect(0, 0, w, vy);
    const v = this.vypocet(), s = this.st, o = J.odvozene(v.P);
    const delka = o.vrchol - (-J.K.RS * o.k);                                  // vnější délka oka
    const xL = s.korekce === 'bryle' ? -21 : -15, xP = Math.max(27, delka + 3.5);
    const m = Math.min(w / (xP - xL), vy / 30), x0 = (w - (xP - xL) * m) / 2 - xL * m, y0 = vy / 2;
    const tr = (x, y) => [x0 + x * m, y0 + y * m];
    kresliRez(ctx, tr, v.P, { vynech: v.umela ? new Set(['cocka', 'cocka_jadro']) : null });
    // umělá čočka
    if (v.umela) {
      const xi = v.so.plochy.find(p => p.nazev === 'iol').x;
      ctx.fillStyle = 'rgba(190,225,255,.9)'; ctx.strokeStyle = '#3d7fb8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x0 + xi * m, y0, 0.45 * m, 3 * m, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (const z of [-1, 1]) { ctx.moveTo(x0 + xi * m, y0 + z * 3 * m); ctx.quadraticCurveTo(x0 + (xi + 0.9) * m, y0 + z * 4.2 * m, x0 + (xi + 0.1) * m, y0 + z * 4.75 * m); } ctx.stroke();
    }
    // brýlová nebo kontaktní čočka
    const kor = s.korekce !== 'zadna' && Math.abs(s.bryle) > 0.01;
    if (s.korekce === 'bryle') {
      const xb = -J.K.BRYLE_VZD, hv = 8.5, d = Math.max(-1.6, Math.min(1.6, s.bryle * 0.16));
      ctx.fillStyle = 'rgba(170,215,255,.55)'; ctx.strokeStyle = '#5aa0d8'; ctx.lineWidth = 1.2; ctx.beginPath();
      const p1 = tr(xb - 0.35, -hv), p2 = tr(xb + 0.35, -hv), p3 = tr(xb + 0.35, hv), p4 = tr(xb - 0.35, hv);
      ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.quadraticCurveTo(x0 + (xb + 0.35 + d) * m, y0, p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.quadraticCurveTo(x0 + (xb - 0.35 - d) * m, y0, p1[0], p1[1]);
      ctx.fill(); ctx.stroke();
      stitek(ctx, T(s.bryle < 0 ? 'rozptylka' : s.bryle > 0 ? 'spojka' : 'sklo') + ' ' + dio(s.bryle), x0 + xb * m, y0 - (hv + 1.2) * m, 'stred');
    } else if (s.korekce === 'kontaktni') {
      ctx.strokeStyle = '#3d9be0'; ctx.lineWidth = Math.max(2, 0.22 * m); ctx.beginPath();
      for (let i = -20; i <= 20; i++) { const rho = 6.3 * i / 20, p = tr(o.vrchol - J.predniRohovka(Math.abs(rho)) - 0.12, rho); i === -20 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      stitek(ctx, T('kontaktní čočka') + ' ' + dio(s.bryle), x0 - 1.5 * m, y0 - 8.6 * m, 'vpravo');
    }
    // paprsky
    const zluta = POM.barva('--warn', '#e0a63f'), modra = POM.barva('--accent', '#6aa6fd');
    const xStart = xL - 0.5;
    const svazek = (so, barva, carkovane) => {
      const N = 9, konce = [], osy = [];
      for (let i = 0; i < N; i++) {
        const yc = (i / (N - 1) * 2 - 1) * o.rp * 1.08;                         // cílová výška na rohovce
        let x = xStart, y, dx, dy;
        if (v.V < 1e-6) { y = yc; dx = 1; dy = 0; }
        else { const d = 1000 / v.V; y = yc * (d + xStart) / d; dx = d; dy = yc; }           // paprsek z bodu na ose ve vzdálenosti d
        const r = J.sleduj(so, x, y, dx, dy, { az: so.sitnice });
        ctx.strokeStyle = barva; ctx.lineWidth = 1.5; ctx.globalAlpha = r.zacloneno ? 0.3 : 0.92;
        ctx.setLineDash(carkovane ? [6, 4] : []);
        ctx.beginPath(); r.body.forEach((b, j) => { const p = tr(b[0], b[1]); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        if (!r.zacloneno) {
          konce.push(r.konec[1]);
          if (isFinite(r.osa) && Math.abs(yc) > 0.3 && Math.abs(yc) < o.rp * 0.75) osy.push(r.osa);
          if (r.osa > so.sitnice + 0.15 && r.osa < xP + 6) {                      // pokračování za sítnici (kam by se paprsky sešly)
            ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.6; ctx.beginPath();
            const a = tr(r.konec[0], r.konec[1]), b = tr(Math.min(r.osa, xP + 0.5), r.konec[1] * (1 - (Math.min(r.osa, xP + 0.5) - so.sitnice) / (r.osa - so.sitnice)));
            ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          }
        }
      }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const ohn = osy.length ? osy.reduce((a, b) => a + b, 0) / osy.length : null;
      return { ohn, rozptyl: konce.length ? Math.max(...konce) - Math.min(...konce) : 0 };
    };
    const a1 = svazek(v.so, zluta, false), a2 = v.so2 ? svazek(v.so2, modra, true) : null;
    this.rozptylMm = a1.rozptyl; this.rozptyl2Mm = a2 ? a2.rozptyl : a1.rozptyl;
    // ohniska
    const ohnisko = (x, barva, text, nahore) => {
      if (x == null || !isFinite(x)) return;
      const xx = Math.min(x, xP + 0.2), p = tr(xx, 0);
      ctx.fillStyle = barva; ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fill(); ctx.stroke();
      stitek(ctx, text, Math.min(p[0], w - 8), p[1] + (nahore ? -20 : 20), p[0] > w - 120 ? 'vpravo' : 'stred');
    };
    const rozdil = a1.ohn == null ? 0 : a1.ohn - v.so.sitnice;
    const kde = Math.abs(rozdil) < 0.12 ? T('ohnisko na sítnici') : T(rozdil < 0 ? 'ohnisko {n} mm před sítnicí' : 'ohnisko {n} mm za sítnicí', { n: POM.cislo(Math.abs(rozdil), 1) });
    ohnisko(a1.ohn, zluta, a2 ? T('svislý řez') + ': ' + kde : kde, true);
    if (a2) { const r2 = a2.ohn - v.so2.sitnice; ohnisko(a2.ohn, modra, T('vodorovný řez') + ': ' + (Math.abs(r2) < 0.12 ? T('ohnisko na sítnici') : T(r2 < 0 ? 'ohnisko {n} mm před sítnicí' : 'ohnisko {n} mm za sítnicí', { n: POM.cislo(Math.abs(r2), 1) })), false); }
    // popisky
    const ps = tr(v.so.sitnice, 0);
    stitek(ctx, T('fovea'), ps[0] + 8, ps[1] + (a2 ? 42 : 30), 'vpravo', '#ffd9a0');
    stitek(ctx, v.V < 1e-6 ? T('světlo z dálky – rovnoběžné paprsky') : T('předmět {d} před okem', { d: T(VZDALENOSTI[s.vzdalenost][1]) }), 8, 16, 'vlevo');
    stitek(ctx, T('nos'), w - 8, vy - 14, 'vpravo', '#cfd6de');
    // okénko: jak oko vidí tabuli s písmeny
    this.nahled(ctx, w, vy, m, v);
  }

  /* Tabule s písmeny rozmazaná kotoučkem, jaký vzniká na sítnici (u astigmatismu elipsou). */
  nahled(ctx, w, vy, m, v) {
    const vel = Math.max(96, Math.min(150, Math.round(w * 0.16))), x = w - vel - 8, y = 34;
    if (w < 380) return;
    if (!this._tab || this._tab.width !== vel * 2) {
      const c = this._tab = document.createElement('canvas'); c.width = c.height = vel * 2;
      const t = c.getContext('2d'); t.fillStyle = '#fff'; t.fillRect(0, 0, c.width, c.height); t.fillStyle = '#111'; t.textAlign = 'center'; t.textBaseline = 'middle';
      const radky = [['E', 0.34], ['F P', 0.2], ['T O Z', 0.125], ['L P E D', 0.08], ['P E C F D', 0.052], ['E D F C Z P', 0.036]];
      let yy = 0.04;
      for (const [txt, vyska] of radky) { t.font = `bold ${Math.round(vyska * c.height)}px Arial, Helvetica, sans-serif`; yy += vyska * 0.62; t.fillText(txt, c.width / 2, yy * c.height); yy += vyska * 0.62 + 0.012; }
    }
    // průměr rozptylového kroužku na sítnici (mm) → podíl velikosti tabule; řádek 6/6 = 5 úhlových minut
    const naMm = 0.0049 * 5 / (0.036 * vel);                                    // mm sítnice na 1 px okénka (5′ ≈ 0,0245 mm)
    const ry = Math.min(vel * 0.3, this.rozptylMm / naMm / 2), rx = Math.min(vel * 0.3, (v.so2 ? this.rozptyl2Mm : this.rozptylMm) / naMm / 2);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, vel, vel, 8); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(x, y, vel, vel);
    const N = rx + ry < 0.6 ? 1 : Math.round(Math.max(40, Math.min(220, rx * ry * 0.9)));
    ctx.globalAlpha = 1 / N;
    for (let i = 0; i < N; i++) {
      const u = i * 2.39996, rr = N === 1 ? 0 : Math.sqrt((i + 0.5) / N);
      ctx.drawImage(this._tab, x + Math.cos(u) * rr * rx, y + Math.sin(u) * rr * ry, vel, vel);
    }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(128,128,128,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x, y, vel, vel, 8); ctx.stroke();
    stitek(ctx, T('takto oko vidí'), x + vel, 16, 'vpravo');
  }
  velikost() { this.pl.prekresli(); }
}

/* ============================== KOMOROVÁ VODA A TLAK ============================== */

class Voda {
  constructor(v) {
    this.naZmenu = v.naZmenu || (() => {});
    this.st = { odtok: 1, tvorba: 1, typ: 'otevreny', kapkyOdtok: false, kapkyTvorba: false, laser: false, roky: 0, zvyrazni: null };
    this.castice = [];
    this.jeviste = v.jeviste;
    this.pl = POM.platno(v.jeviste, () => this.kresli());
    this._krok = this._krok.bind(this);
    this.bezi = false;
  }
  /* Tlak a související veličiny z nastavení. */
  vypocet() {
    const s = this.st, uzavreny = s.typ === 'uzavreny';
    const blok = uzavreny && !s.laser ? 1 - s.odtok : 0;                           // zornicový blok: voda se hromadí za duhovkou
    const F = 2.5 * s.tvorba * (s.kapkyTvorba ? 0.68 : 1);
    const C = Math.max(0.012, 0.3 * (uzavreny ? (s.laser ? 1 : Math.pow(s.odtok, 1.6)) : s.odtok));
    const U = s.kapkyOdtok ? 0.9 : 0.25;                                             // odtok „druhou cestou“ přes řasnaté těleso
    const tlak = Math.min(72, J.nitroocniTlak(F, C, 9, Math.min(U, F * 0.6)));
    // úbytek nervových vláken: čím vyšší tlak a delší doba, tím větší prohlubeň terče
    const skoda = Math.min(1, s.roky * Math.max(0, tlak - 20) / 260);      // u uzávěru úhlu se čas počítá ve dnech
    return { F, C, U, tlak, blok, bombe: blok, skoda };
  }
  nastav(z) {
    z = z || {};
    Object.assign(this.st, { odtok: 1, tvorba: 1, typ: 'otevreny', kapkyOdtok: false, kapkyTvorba: false, laser: false, roky: 0, zvyrazni: z.zvyrazni || null });
    if (z.odtok != null) this.st.odtok = z.odtok;
    if (z.typ) this.st.typ = z.typ;
    if (z.odtok != null && z.odtok < 0.6 && this.st.typ !== 'uzavreny') this.st.roky = 8;
    this.napln();
    if (this._ovl) this._ovl();
    this.spust(); this.naZmenu({});
  }
  napln() {
    this.castice = [];
    for (let i = 0; i < 105; i++) this.castice.push({ u: Math.random() * 0.98, strana: Math.random() < 0.5 ? -1 : 1, bok: Math.random() - 0.5, rychlost: 0.75 + Math.random() * 0.5 });
  }
  ovladani(lista, spodek) {
    const s = this.st, zmena = () => { this.naZmenu({}); };
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      POM.pripoj(lista, h('span', { class: 'nadpis', text: 'Komorová voda a tlak' }),
        POM.prepinac([['otevreny', 'Otevřený úhel', 'Nejčastější glaukom: zanesený odtok, tlak roste pomalu'], ['uzavreny', 'Uzávěr úhlu', 'Akutní záchvat: duhovka ucpe odtok']], s.typ, id => { s.typ = id; s.laser = false; s.roky = 0; stavej(); zmena(); }, 'Typ'),
        h('span', { class: 'mezera' }),
        h('label', { class: 'tl tl-maly', title: 'Kapky, které otevírají druhou odtokovou cestu' }, h('input', { type: 'checkbox', checked: s.kapkyOdtok, onchange: e => { s.kapkyOdtok = e.target.checked; zmena(); } }), h('span', { text: 'Kapky: lepší odtok' })),
        h('label', { class: 'tl tl-maly', title: 'Kapky, které tlumí tvorbu komorové vody' }, h('input', { type: 'checkbox', checked: s.kapkyTvorba, onchange: e => { s.kapkyTvorba = e.target.checked; zmena(); } }), h('span', { text: 'Kapky: menší tvorba' })),
        s.typ === 'uzavreny' ? h('label', { class: 'tl tl-maly', title: 'Laserem vytvořený otvor v duhovce obejde ucpanou zornici' }, h('input', { type: 'checkbox', checked: s.laser, onchange: e => { s.laser = e.target.checked; zmena(); } }), h('span', { text: 'Laser: otvor v duhovce' })) : null);
      spodek.append(
        POM.posuvnik({ nazev: s.typ === 'uzavreny' ? 'Průchodnost zornice a úhlu' : 'Průchodnost odtoku', od: 0.05, do: 1, krok: 0.01, hodnota: s.odtok, format: x => Math.round(x * 100) + ' %', naZmenu: x => { s.odtok = x; zmena(); } }),
        POM.posuvnik({ nazev: s.typ === 'uzavreny' ? 'Dny bez léčby' : 'Roky bez léčby', od: 0, do: 20, krok: 1, hodnota: s.roky, format: x => String(x), naZmenu: x => { s.roky = x; zmena(); } }));
    };
    this._ovl = stavej; stavej();
    if (!this.castice.length) this.napln();
    this.spust();
  }
  info(el) {
    const v = this.vypocet(), t = v.tlak, s = this.st;
    el.textContent = '';
    const pasmo = t < 10 ? ['nízký', ''] : t <= 21 ? ['v normě', 'dobre'] : t <= 30 ? ['zvýšený', 'tip'] : ['vysoký – nebezpečný', 'pozor'];
    el.className = 'ramecek ' + pasmo[1];
    el.append(h('h3', { text: 'Nitrooční tlak' }),
      h('div', { class: 'mereni' }, h('b', { text: POM.cislo(t, 0) }), h('span', { text: 'mmHg' }), h('span', { text: '– ' + T(pasmo[0]) })),
      h('p', { text: t <= 21 ? 'Tvorba a odtok komorové vody jsou v rovnováze. Normální tlak je 10–21 mmHg.' :
        s.typ === 'uzavreny' && t > 40 ? 'Duhovka ucpala komorový úhel a tlak prudce stoupl. Tohle je akutní záchvat: krutá bolest, zamlžené vidění, duhové kruhy kolem světel. Nerv se poškozuje během hodin – nutná okamžitá léčba.' :
        s.typ === 'uzavreny' ? 'Duhovka zčásti zakrývá komorový úhel a tlak stoupá. Při částečném uzávěru bývají přechodné bolesti oka a hlavy a duhové kruhy kolem světel, hlavně večer – varování před akutním záchvatem.' :
        'Voda odtéká hůř, než se tvoří, a tlak stoupá. Nebolí to a člověk nic nepozná – nervová vlákna ale pomalu odumírají.' }),
      h('dl', { class: 'hodnoty' }, [['Tvorba vody', POM.cislo(v.F, 1) + ' µl/min'], ['Úbytek nervových vláken', Math.round(v.skoda * 100) + ' %'],
        ['Prohlubeň terče', POM.cislo(0.3 + 0.62 * v.skoda, 1) + ' ' + T('šířky terče')]].flatMap(q => [h('dt', { text: q[0] }), h('dd', { text: q[1] })])),
      h('p', { class: 'pozn', text: 'Modré tečky: 1 voda vzniká v řasnatém tělese, 2 protéká zornicí, 3 v komorovém úhlu se protlačí trámčinou, 4 Schlemmovým kanálem odtéká do žil.' }));
    if (v.skoda > 0.05) el.append(h('p', { class: 'pozn', text: 'Co nerv jednou ztratil, už se nevrátí. Léčba – kapky, laser, operace – proto míří na snížení tlaku, aby se úbytek zastavil.' }));
  }
  spust() { if (!this.bezi) { this.bezi = true; this.cas = performance.now(); requestAnimationFrame(this._krok); } }
  pauza() { this.bezi = false; }
  _krok(ted) {
    if (!this.bezi) return;
    if (this.jeviste.hidden || !this.jeviste.clientWidth) { this.bezi = false; return; }
    const dt = Math.min(0.05, (ted - this.cas) / 1000); this.cas = ted;
    this.simuluj(dt); this.pl.prekresli();
    requestAnimationFrame(this._krok);
  }

  /* Dráha kapky: seznam bodů [ρ, z] od řasnatého výběžku po Schlemmův kanál pro daný stav oka. */
  draha(o, ras, du) {
    const pl = J.cockaPlochy(o), rp = o.rp, B = J.BODY;
    return [
      [ras.hrot[0] - 0.12, ras.hrot[1] + 0.22], [ras.hrot[0] - 0.42, ras.hrot[1] + 0.34],
      [(rp + 4.6) / 2 + 0.6, (pl.predni(4.2) + du.zadni[12][1]) / 2 + 0.02],
      [rp + 0.45, pl.predni(rp + 0.4) + 0.1],
      [rp - 0.12, (du.zadni[0][1] + du.predni[0][1]) / 2],                          // zornice
      [rp + 0.6, du.predni[2][1] + 0.5], [3.6, du.predni[12][1] + 0.55], [5.0, J.zadniRohovka(5.0) - 0.28],
      [B.S[0] + 0.12, (B.S[1] + B.SP[1]) / 2 - 0.06],                               // trámčina
      [5.74, 9.44]                                                                   // Schlemmův kanál
    ];
  }
  simuluj(dt) {
    const v = this.vypocet(), s = this.st;
    // tvorba: nové kapky u výběžků nahoře i dole
    this.dluh = (this.dluh || 0) + dt * 13 * v.F / 2.5;
    while (this.dluh > 1) { this.dluh -= 1; this.castice.push({ u: 0, strana: Math.random() < 0.5 ? -1 : 1, bok: (Math.random() - 0.5), rychlost: 0.75 + Math.random() * 0.5 }); }
    const pruchodZornici = s.typ === 'uzavreny' && !s.laser ? Math.max(0.03, Math.pow(s.odtok, 1.3)) : 1;
    const pruchodOdtoku = Math.max(0.02, v.C / 0.3 + (v.U - 0.25) * 0.12);
    for (const c of this.castice) {
      let r = 0.115 * c.rychlost;
      if (c.u > 0.3 && c.u < 0.46) r *= pruchodZornici;                              // úžina mezi duhovkou a čočkou
      if (c.u > 0.8) r *= pruchodOdtoku * 0.9;                                       // trámčina
      c.u += r * dt;
    }
    this.castice = this.castice.filter(c => c.u < 1);
    if (this.castice.length > 520) this.castice.splice(0, this.castice.length - 520);
  }

  kresli() {
    const { ctx, w, h: vy } = this.pl;
    if (!w) return;
    ctx.clearRect(0, 0, w, vy);
    const v = this.vypocet(), s = this.st;
    const P = { zornice: s.typ === 'uzavreny' ? 4.6 : 3.4, bombe: v.bombe };
    const siroke = w > 640, plochaW = siroke ? w * 0.62 : w, plochaH = siroke ? vy : vy * 0.48;
    // výřez: přední část oka, x od −1 do 9 mm (rohovka vlevo), y ±8,2 mm
    const m = Math.min(plochaW / 10.5, plochaH / 16.6), x0 = (plochaW - 10.5 * m) / 2 + 0.8 * m, y0 = plochaH / 2;
    const tr = (x, y) => [x0 + x * m, y0 + y * m];
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, plochaW, plochaH); ctx.clip();
    const { o } = kresliRez(ctx, tr, P, {});
    const du = J.obrysDuhovky(o), ras = J.obrysRasnateho(o), d = this.draha(o, ras, du), vr = o.vrchol;
    if (s.typ === 'uzavreny' && s.laser) {                                           // otvor v duhovce po laseru
      const i = 19, p = tr(vr - (du.predni[i][1] + du.zadni[i][1]) / 2, -du.predni[i][0]);
      ctx.fillStyle = BARVY.predni_komora; ctx.fillRect(p[0] - 0.42 * m, p[1] - 0.16 * m, 0.84 * m, 0.32 * m);
      stitek(ctx, T('otvor po laseru'), p[0] + 0.8 * m, p[1] - 0.2 * m, 'vlevo');
    }
    // kapky
    const bod = (c) => {
      let u = c.u, pts = d;
      if (s.typ === 'uzavreny' && s.laser && c.u > 0.22 && c.u < 0.62 && c.bok > -0.15) {     // zkratka otvorem v duhovce
        const i = 19, o1 = [du.zadni[i][0], du.zadni[i][1] - 0.1], o2 = [du.predni[i][0], du.predni[i][1] + 0.3];
        pts = [d[0], d[1], o1, o1, o2, o2, d[6], d[7], d[8], d[9]];
      }
      const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
      const a = pts[i], b = pts[i + 1], rho = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const rozptyl = (u > 0.5 && u < 0.82 ? 0.5 : 0.12) * c.bok;
      return tr(vr - z - rozptyl * 0.8, c.strana * (rho + rozptyl * 0.3));
    };
    ctx.fillStyle = '#1f7ae0';
    for (const c of this.castice) { const p = bod(c); ctx.globalAlpha = c.u > 0.93 ? (1 - c.u) / 0.07 : 0.9; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.6, 0.075 * m), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    // číslované popisky cesty
    const cislo = (n, rho, z, text, dx, dy, zar) => {
      const p = tr(vr - z, -rho);
      ctx.fillStyle = '#1f7ae0'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 10, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), p[0], p[1] + 0.5);
      if (plochaW > 430) stitek(ctx, T(text), p[0] + dx, p[1] + dy, zar);
    };
    cislo(1, ras.hrot[0] + 0.35, ras.hrot[1] - 0.25, 'řasnaté těleso tvoří vodu', 14, 16, 'vlevo');
    cislo(2, o.rp - 0.55, o.cockaPred + 0.75, 'zornicí do přední komory', -14, 24, 'vpravo');
    cislo(3, 5.15, 9.62, 'komorový úhel a trámčina', -14, -20, 'vpravo');
    cislo(4, 6.25, 9.75, 'Schlemmův kanál → žíly', 12, -22, 'vlevo');
    ctx.restore();

    // tlakoměr, terč nervu a zorné pole
    const px = siroke ? plochaW + 10 : 10, py = siroke ? 14 : plochaH + 8, pw = siroke ? w - plochaW - 20 : w - 20, ph = siroke ? vy - 28 : vy - plochaH - 16;
    this.tlakomer(ctx, px, py, pw, v.tlak);
    const vel = Math.min(siroke ? (ph - 96) / 2 - 22 : ph - 86, siroke ? pw : (pw - 16) / 2, 190);
    const yk = py + 62;
    if (vel > 44) {
      const x1 = siroke ? px + (pw - vel) / 2 : px + (pw / 2 - vel) / 2, x2 = siroke ? x1 : px + pw / 2 + (pw / 2 - vel) / 2, y2 = siroke ? yk + vel + 40 : yk;
      this.tercNahled(ctx, x1, yk + 18, vel, v.skoda);
      stitek(ctx, T('terč zrakového nervu'), x1 + vel / 2, yk + 4, 'stred');
      this.poleNahled(ctx, x2, y2 + 18, vel, v.skoda);
      stitek(ctx, T('zorné pole'), x2 + vel / 2, y2 + 4, 'stred');
    }
  }
  tlakomer(ctx, x, y, sirka, tlak) {
    const max = 60, na = t => x + Math.min(1, t / max) * sirka;
    const pasma = [[0, 10, '#6f8fb5'], [10, 21, '#43a56e'], [21, 30, '#e0a63f'], [30, 60, '#d9534a']];
    for (const p of pasma) { ctx.fillStyle = p[2]; ctx.beginPath(); ctx.roundRect(na(p[0]) + 1, y + 26, na(p[1]) - na(p[0]) - 2, 12, 4); ctx.fill(); }
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = POM.barva('--text-muted', '#b0b0b0'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of [10, 21, 30, 45]) ctx.fillText(String(t), na(t), y + 41);
    const xx = na(tlak);
    ctx.fillStyle = POM.barva('--text', '#e0e0e0'); ctx.beginPath(); ctx.moveTo(xx, y + 25); ctx.lineTo(xx - 7, y + 13); ctx.lineTo(xx + 7, y + 13); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = xx < x + 60 ? 'left' : xx > x + sirka - 60 ? 'right' : 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(POM.cislo(tlak, 0) + ' mmHg', xx, y + 10);
  }
  tercNahled(ctx, x, y, vel, skoda) {
    const klic = vel + ':' + Math.round(skoda * 25);
    if (this._tercKlic !== klic) {
      this._tercKlic = klic;
      const c = this._terc = document.createElement('canvas'); c.width = c.height = Math.round(vel * 2);
      root.OKO_POZADI.kresli(c.getContext('2d'), c.width, c.height, { nalez: 'glaukom', stupen: skoda, stred: [root.OKO_POZADI.TERC.x, root.OKO_POZADI.TERC.y], sirka: 3.6 });
    }
    ctx.save(); ctx.beginPath(); ctx.arc(x + vel / 2, y + vel / 2, vel / 2, 0, 7); ctx.clip(); ctx.drawImage(this._terc, x, y, vel, vel); ctx.restore();
    ctx.strokeStyle = 'rgba(128,128,128,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + vel / 2, y + vel / 2, vel / 2, 0, 7); ctx.stroke();
  }
  /* Zorné pole pravého oka: výpadky u glaukomu začínají obloukem kolem středu a u nosu, střed vydrží nejdéle. */
  poleNahled(ctx, x, y, vel, skoda) {
    const cx = x + vel / 2, cy = y + vel / 2, R = vel / 2;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    ctx.fillStyle = '#f4f4ee'; ctx.fillRect(x, y, vel, vel);
    ctx.fillStyle = '#16161a';
    const N = 26;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u = (i + 0.5) / N * 2 - 1, w2 = (j + 0.5) / N * 2 - 1, r = Math.hypot(u, w2);
      if (r > 1) continue;
      const uh = Math.atan2(-w2, u);
      // citlivost: střed nejodolnější; nosní strana (u < 0 u pravého oka) a oblouky nad a pod středem padají první
      const oblouk = Math.exp(-Math.pow((r - 0.42) / 0.16, 2)) * (0.55 + 0.45 * Math.abs(Math.sin(uh))) * (u < 0.35 ? 1 : 0.35);
      const nos = Math.max(0, -u) * 0.7 * (0.5 + r), okraj = Math.pow(r, 2.2) * 0.9;
      const zranitelnost = Math.max(oblouk * 0.9, nos, okraj) * (w2 < 0 ? 1.12 : 0.94) + 0.06 * Math.sin(i * 12.9 + j * 78.2);
      const ztrata = Math.max(0, Math.min(1, (skoda * 1.25 - (1 - zranitelnost)) * 3.2));
      if (ztrata > 0.02) { ctx.globalAlpha = ztrata; ctx.fillRect(x + i / N * vel, y + j / N * vel, vel / N + 0.6, vel / N + 0.6); }
    }
    ctx.globalAlpha = 1;
    // slepá skvrna (15° ke spánku) a fixační křížek
    ctx.fillStyle = '#16161a'; ctx.beginPath(); ctx.ellipse(cx + R * 0.3, cy + R * 0.03, R * 0.055, R * 0.07, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(128,128,128,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  }
  velikost() { this.pl.prekresli(); }
}

root.OKO_REZ = { kresliRez, Optika, Voda, BARVY, VZDALENOSTI };
})(typeof self !== 'undefined' ? self : this);
