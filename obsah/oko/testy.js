/* Oko – pokusy s vlastníma očima: slepá skvrna, Amslerova mřížka, paobraz, vedoucí oko.
 * Nejsou to lékařské testy; mají ukázat, jak oko funguje.
 */
(function (root) {
'use strict';
const POM = root.OKO_POM, h = POM.h, T = POM.T;

const NAZVY = { slepa: 'Slepá skvrna', amsler: 'Amslerova mřížka', paobraz: 'Paobraz', dominantni: 'Vedoucí oko' };

class Testy {
  constructor(v) {
    this.jeviste = v.jeviste; this.naZmenu = v.naZmenu || (() => {});
    this.ktery = 'slepa';
    this.st = { oko: 'prave', cara: false, roztec: 0.62, vpmd: false, kresleni: false, faze: 'priprava', zbyva: 0 };
    v.jeviste.classList.add('test-jeviste');
    this.pl = null; this.tahy = [];
  }
  nastav(z, varianta) {
    if (varianta && NAZVY[varianta]) this.ktery = varianta;
    clearInterval(this.casovac); this.st.faze = 'priprava'; this.tahy = [];
    this.postav();
    if (this._ovl) this._ovl();
    this.naZmenu({});
  }
  ovladani(lista, spodek, varianta) {
    if (varianta && NAZVY[varianta]) this.ktery = varianta;
    const s = this.st;
    const stavej = () => {
      lista.textContent = ''; spodek.textContent = '';
      lista.append(POM.prepinac(Object.keys(NAZVY).map(id => [id, NAZVY[id]]), this.ktery, id => { this.ktery = id; clearInterval(this.casovac); s.faze = 'priprava'; this.tahy = []; this.postav(); stavej(); this.naZmenu({ kontext: { typ: 'scena', id: 'test:' + id } }); }, 'Pokus'));
      if (this.ktery === 'slepa') {
        POM.pripoj(lista, h('span', { class: 'mezera' }), POM.prepinac([['prave', 'Pravé oko'], ['leve', 'Levé oko']], s.oko, id => { s.oko = id; this.kresli(); }, 'Oko'),
          h('label', { class: 'tl tl-maly', title: 'Mozek chybějící místo doplní okolím' }, h('input', { type: 'checkbox', checked: s.cara, onchange: e => { s.cara = e.target.checked; this.kresli(); } }), h('span', { text: 'Čára přes tečku' })));
        spodek.append(POM.posuvnik({ nazev: 'Vzdálenost křížku a tečky', od: 0.3, do: 0.86, krok: 0.01, hodnota: s.roztec, format: x => Math.round(x * 100) + ' %', naZmenu: x => { s.roztec = x; this.kresli(); } }));
      } else if (this.ktery === 'amsler') {
        POM.pripoj(lista, h('span', { class: 'mezera' }),
          h('label', { class: 'tl tl-maly', title: 'Jak mřížku vidí člověk s makulární degenerací' }, h('input', { type: 'checkbox', checked: s.vpmd, onchange: e => { s.vpmd = e.target.checked; this.kresli(); } }), h('span', { text: 'Ukázat nemocnou mřížku' })),
          h('label', { class: 'tl tl-maly', title: 'Prstem nebo myší zakreslete místa, kde se čáry vlní nebo chybí' }, h('input', { type: 'checkbox', checked: s.kresleni, onchange: e => { s.kresleni = e.target.checked; this.kresli(); } }), h('span', { text: 'Zakreslovat' })),
          h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: 'Smazat', onclick: () => { this.tahy = []; this.kresli(); } }));
      } else if (this.ktery === 'paobraz') {
        POM.pripoj(lista, h('span', { class: 'mezera' }), h('button', { type: 'button', class: 'tl tl-plne tl-maly', text: s.faze === 'priprava' ? '▶ Začít (20 s)' : '↺ Znovu', onclick: () => { this.spustPaobraz(); stavej(); } }));
      }
    };
    this._ovl = stavej; stavej();
    if (!this.pl) this.postav();
  }
  postav() {
    if (!this.pl) {
      this.pl = POM.platno(this.jeviste, () => this.kresli());
      const c = this.pl.platno;
      c.style.touchAction = 'none';
      let kreslim = false;
      c.addEventListener('pointerdown', e => { if (this.ktery !== 'amsler' || !this.st.kresleni) return; kreslim = true; try { c.setPointerCapture(e.pointerId); } catch (x) {} this.tahy.push([[e.offsetX, e.offsetY]]); });
      c.addEventListener('pointermove', e => { if (!kreslim) return; this.tahy[this.tahy.length - 1].push([e.offsetX, e.offsetY]); this.kresli(); });
      const konec = () => { kreslim = false; };
      c.addEventListener('pointerup', konec); c.addEventListener('pointercancel', konec);
    }
    this.kresli();
  }
  spustPaobraz() {
    clearInterval(this.casovac);
    this.st.faze = 'divam'; this.st.zbyva = 20; this.kresli(); this.naZmenu({});
    this.casovac = setInterval(() => {
      this.st.zbyva--;
      if (this.st.zbyva <= 0) { clearInterval(this.casovac); this.st.faze = 'bila'; this.naZmenu({}); }
      this.kresli();
    }, 1000);
  }
  pauza() { clearInterval(this.casovac); if (this.st.faze === 'divam') this.st.faze = 'priprava'; }

  kresli() {
    if (!this.pl || !this.pl.w) return;
    const { ctx, w, h: vy } = this.pl;
    ctx.clearRect(0, 0, w, vy);
    this['kresli_' + this.ktery](ctx, w, vy);
  }

  kresli_slepa(x, w, vy) {
    const s = this.st, cy = vy / 2, d = Math.min(w * 0.86, 900) * s.roztec, prave = s.oko === 'prave';
    x.fillStyle = '#fbfbf6'; x.fillRect(0, 0, w, vy);
    const kx = w / 2 + (prave ? -d / 2 : d / 2), tx = w / 2 + (prave ? d / 2 : -d / 2);
    if (s.cara) { x.strokeStyle = '#1e5fbf'; x.lineWidth = 10; x.beginPath(); x.moveTo(prave ? kx + 40 : tx - 90, cy); x.lineTo(prave ? tx + 90 : kx - 40, cy); x.stroke(); }
    x.strokeStyle = '#111'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(kx - 16, cy); x.lineTo(kx + 16, cy); x.moveTo(kx, cy - 16); x.lineTo(kx, cy + 16); x.stroke();
    x.fillStyle = s.cara ? '#fbfbf6' : '#111'; x.beginPath(); x.arc(tx, cy, s.cara ? 20 : 15, 0, 7); x.fill();
    if (s.cara) { x.fillStyle = '#c0392b'; x.beginPath(); x.arc(tx, cy, 9, 0, 7); x.fill(); }
    x.fillStyle = '#444'; x.font = '14px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'top';
    x.fillText(T(prave ? 'Zakryjte LEVÉ oko a pravým se dívejte na křížek' : 'Zakryjte PRAVÉ oko a levým se dívejte na křížek'), w / 2, 14);
  }

  kresli_amsler(x, w, vy) {
    const s = this.st, vel = Math.min(w, vy) - 36, x0 = (w - vel) / 2, y0 = (vy - vel) / 2, n = 20, krok = vel / n;
    x.fillStyle = '#fbfbf6'; x.fillRect(0, 0, w, vy);
    const posun = (px, py) => {                                             // pokřivení u nemocné mřížky
      if (!s.vpmd) return [px, py];
      const dx = (px - (x0 + vel * 0.56)) / vel, dy = (py - (y0 + vel * 0.47)) / vel, r2 = dx * dx + dy * dy, sila = Math.exp(-r2 / 0.02) * vel * 0.045;
      return [px + sila * Math.sin(dy * 40) * 1.2 + sila * dx * 6, py + sila * Math.cos(dx * 34) * 1.2 + sila * dy * 6];
    };
    x.strokeStyle = '#111'; x.lineWidth = 1.2;
    for (let i = 0; i <= n; i++) {
      x.beginPath(); for (let j = 0; j <= n * 6; j++) { const p = posun(x0 + i * krok, y0 + j * krok / 6); j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } x.stroke();
      x.beginPath(); for (let j = 0; j <= n * 6; j++) { const p = posun(x0 + j * krok / 6, y0 + i * krok); j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } x.stroke();
    }
    if (s.vpmd) { const g = x.createRadialGradient(x0 + vel * 0.57, y0 + vel * 0.46, 0, x0 + vel * 0.57, y0 + vel * 0.46, vel * 0.13); g.addColorStop(0, 'rgba(60,56,52,.92)'); g.addColorStop(0.6, 'rgba(90,86,80,.6)'); g.addColorStop(1, 'rgba(120,116,110,0)'); x.fillStyle = g; x.beginPath(); x.arc(x0 + vel * 0.57, y0 + vel * 0.46, vel * 0.13, 0, 7); x.fill(); }
    x.fillStyle = '#111'; x.beginPath(); x.arc(x0 + vel / 2, y0 + vel / 2, Math.max(4, vel * 0.012), 0, 7); x.fill();
    x.strokeStyle = 'rgba(214,48,49,.75)'; x.lineWidth = Math.max(8, vel * 0.03); x.lineCap = 'round'; x.lineJoin = 'round';
    for (const tah of this.tahy) { x.beginPath(); tah.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); if (tah.length === 1) x.lineTo(tah[0][0] + 0.1, tah[0][1]); x.stroke(); }
  }

  kresli_paobraz(x, w, vy) {
    const s = this.st, vel = Math.min(w, vy) * 0.8, cx = w / 2, cy = vy / 2;
    x.fillStyle = s.faze === 'bila' ? '#fdfdfd' : '#f2f2f2'; x.fillRect(0, 0, w, vy);
    if (s.faze !== 'bila') {
      // obrázek v doplňkových barvách: po únavě čípků se objeví v barvách skutečných
      x.fillStyle = '#e8862a'; x.fillRect(cx - vel / 2, cy - vel * 0.38, vel, vel * 0.5);                 // obloha (oranžová → modrá)
      x.fillStyle = '#c05ad0'; x.fillRect(cx - vel / 2, cy + vel * 0.12, vel, vel * 0.26);                // tráva (fialová → zelená)
      x.fillStyle = '#2a2acd'; x.beginPath(); x.arc(cx + vel * 0.28, cy - vel * 0.22, vel * 0.07, 0, 7); x.fill();   // slunce (modré → žluté)
      x.fillStyle = '#30c8c8'; x.fillRect(cx - vel * 0.22, cy - vel * 0.02, vel * 0.3, vel * 0.2);        // dům (tyrkysový → červený)
      x.fillStyle = '#e8e8e8'; x.beginPath(); x.moveTo(cx - vel * 0.26, cy - vel * 0.02); x.lineTo(cx - vel * 0.07, cy - vel * 0.17); x.lineTo(cx + vel * 0.12, cy - vel * 0.02); x.closePath(); x.fill();   // střecha (světlá → tmavá)
      x.fillStyle = '#e04ad0'; x.beginPath(); x.arc(cx + vel * 0.3, cy + vel * 0.02, vel * 0.09, 0, 7); x.fill(); x.fillStyle = '#5a8ad8'; x.fillRect(cx + vel * 0.285, cy + vel * 0.08, vel * 0.03, vel * 0.1);   // strom
    }
    x.fillStyle = s.faze === 'bila' ? '#111' : '#fff'; x.strokeStyle = '#111'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#333'; x.font = '600 15px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'top';
    x.fillText(s.faze === 'priprava' ? T('Stiskněte Začít a 20 sekund se dívejte na tečku uprostřed') : s.faze === 'divam' ? T('Dívejte se na tečku, nemrkejte příliš… {n}', { n: s.zbyva }) : T('Dívejte se dál na tečku – co vidíte na bílé ploše?'), cx, 14);
  }

  kresli_dominantni(x, w, vy) {
    const cx = w / 2, cy = vy / 2, r = Math.min(w, vy) * 0.2;
    x.fillStyle = '#fbfbf6'; x.fillRect(0, 0, w, vy);
    for (let i = 4; i >= 1; i--) { x.fillStyle = i % 2 ? '#c0392b' : '#fbfbf6'; x.beginPath(); x.arc(cx, cy, r * i / 4, 0, 7); x.fill(); }
    x.fillStyle = '#111'; x.beginPath(); x.arc(cx, cy, r * 0.06, 0, 7); x.fill();
    x.fillStyle = '#444'; x.font = '14px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'top';
    x.fillText(T('Terč pro pokus – postup je v panelu'), cx, 14);
  }

  info(el) {
    el.textContent = '';
    const kroky = seznam => h('ol', null, seznam.map(t => h('li', { text: t })));
    if (this.ktery === 'slepa') el.append(h('h3', { text: 'Najděte svou slepou skvrnu' }),
      kroky(['Posaďte se asi 50 cm od obrazovky.', 'Zakryjte si jedno oko podle pokynu nahoře.', 'Druhým okem se upřeně dívejte na křížek – tečku sledujte jen koutkem oka.', 'Pomalu se přibližujte k obrazovce. V určité vzdálenosti tečka zmizí. Když se přiblížíte ještě víc, zase se objeví.']),
      h('p', { text: 'Tečka zmizí ve chvíli, kdy její obraz dopadne na terč zrakového nervu – místo, kde ze sítnice vystupují nervová vlákna a kde nejsou žádné světločivné buňky.' }),
      h('div', { class: 'ramecek tip' }, h('h3', { text: '💡 Mozek díru zalepí' }), h('p', { text: 'Zapněte volbu Čára přes tečku. Když červená tečka zmizí, neuvidíte v čáře mezeru – mozek si chybějící kousek domyslí podle okolí. Proto o své slepé skvrně běžně nevíme.' })),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '📖 Terč zrakového nervu', onclick: () => this.naZmenu({ kontext: { typ: 'cast', id: 'terc' } }) })));
    else if (this.ktery === 'amsler') el.append(h('h3', { text: 'Amslerova mřížka' }),
      h('p', { text: 'Jednoduchá pomůcka, kterou si lidé s makulární degenerací kontrolují žlutou skvrnu. Pokřivení čar může být první známkou, že nemoc přechází do vlhké formy.' }),
      kroky(['Nasaďte si brýle na čtení, pokud je nosíte, a dívejte se ze vzdálenosti asi 30 cm.', 'Zakryjte si jedno oko.', 'Dívejte se pořád na tečku uprostřed.', 'Vnímejte okolní mřížku: jsou všechny čáry rovné? Vidíte všechny čtyři rohy? Nechybí někde čtverečky, není někde šmouha?', 'Totéž zopakujte druhým okem.']),
      h('div', { class: 'ramecek pozor' }, h('p', { text: 'Pokud se čáry vlní, lámou nebo je někde tmavá skvrna, objednejte se během několika dnů k očnímu lékaři. Tento pokus vyšetření nenahrazuje – a normální výsledek nemoc nevylučuje.' })),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '📖 Makulární degenerace', onclick: () => this.naZmenu({ kontext: { typ: 'nemoc', id: 'vpmd' } }) })));
    else if (this.ktery === 'paobraz') el.append(h('h3', { text: 'Paobraz – unavené čípky' }),
      kroky(['Stiskněte Začít.', 'Dívejte se 20 sekund bez uhýbání na bílou tečku uprostřed podivně barevného obrázku.', 'Obrázek zmizí – dívejte se dál na tečku na bílé ploše.']),
      h('p', { text: 'Na bílé ploše se na několik sekund objeví tentýž obrázek ve správných barvách: modrá obloha, zelená tráva, žluté slunce, červený dům.' }),
      h('p', { text: 'Čípky, které se dlouho dívaly na jednu barvu, se unaví a na chvíli hůř reagují. Bílé světlo dráždí všechny tři druhy čípků – ty unavené ale odpovídají slaběji, a mozek tak dostane signál doplňkové barvy.' }),
      h('div', { class: 'akce' }, h('button', { type: 'button', class: 'tl tl-obrys tl-maly', text: '📖 Tyčinky a čípky', onclick: () => this.naZmenu({ kontext: { typ: 'cast', id: 'tycinky_cipky' } }) })));
    else el.append(h('h3', { text: 'Které oko je vedoucí' }),
      h('p', { text: 'Stejně jako máme šikovnější ruku, dává mozek přednost i jednomu oku – tomu se říká vedoucí (dominantní) oko.' }),
      kroky(['Natáhněte obě ruce před sebe a z dlaní vytvořte malý trojúhelníkový otvor.', 'Oběma očima se otvorem dívejte na terč na obrazovce.', 'Zavřete levé oko. Vidíte terč pořád v otvoru? Pak je vedoucí pravé oko.', 'Pokud terč uskočil stranou a v otvoru ho vidíte až po zavření pravého oka, je vedoucí levé oko.']),
      h('p', { text: 'Asi dvě třetiny lidí mají vedoucí oko pravé. Hodí se to vědět při střelbě, fotografování nebo při výběru kontaktních čoček na dálku a na blízko.' }));
  }
  velikost() { if (this.pl) this.pl.prekresli(); }
}

root.OKO_TESTY = { Testy, NAZVY };
})(typeof self !== 'undefined' ? self : this);
