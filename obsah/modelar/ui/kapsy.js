/* Modelář 3D – kapsa na kupovaný díl a hotový otvor (Úpravy → 🧲 / 🔌): klik na plochu, výběr výrobku, náhled. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  M.vytvorKapsy = function (S) {
    const DILY = ['magnet', 'lozisko', 'matice', 'tyc', 'baterie', 'vlastni'], OTVORY = ['kabel', 'konektor', 'vypinac', 'zasuvka', 'vlastni'];
    let posledni = { kapsaDil: 'magnet6x2', otvorDil: 'usbcVidlice' }, rezim = 'kapsaDil';
    const vyrobek = () => M.VYROBKY[$('kapVyrobek').value] || M.VYROBKY.magnet6x2, je = id => !$(id).hidden;
    const N = M.panelNaPlose(S, {
      id: 'kap', nadpis: '🧲 Kapsa na díl', navod: 'kapsaDil', tesneTeleso: true, dalsi: true, ok: 'Přidat',
      rezimy: { kapsaDil: 'Kapsa na díl: klikni na plochu, kam díl přijde', otvorDil: 'Otvor: klikni na stěnu, kudy povede' },
      telo: `<div class="radek"><label for="kapSkupina">Co to je</label><select id="kapSkupina"></select></div>
        <div class="radek"><label for="kapVyrobek">Výrobek</label><select id="kapVyrobek"></select></div>
        <div class="radek" id="kapRPrumer"><label for="kapPrumer">Průměr / klíč</label><input id="kapPrumer" value="10" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRDelka"><label for="kapDelka">Délka</label><input id="kapDelka" value="20" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRSirka"><label for="kapSirka">Šířka</label><input id="kapSirka" value="10" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRRohy"><label for="kapRohy">Zaoblení rohů</label><input id="kapRohy" value="0" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRPoloha"><label for="kapPoloha">Poloha dílu</label><select id="kapPoloha"><option value="stojato">Nastojato</option><option value="nalezato">Naležato</option></select></div>
        <div class="radek" id="kapRDil"><label for="kapDil">Délka tyčky</label><input id="kapDil" value="40" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRHloubka"><label for="kapHloubka">Hloubka</label><input id="kapHloubka" value="" placeholder="auto" title="Prázdné = podle výrobku" inputmode="decimal"> mm</div>
        <div class="radek"><label for="kapUlozeni">Uložení</label><select id="kapUlozeni"><option value="volne">Volně (zasunout)</option><option value="tesne">Natěsno (zatlačit)</option></select></div>
        <div class="radek"><label for="kapVule">Vůle na stranu</label><input id="kapVule" inputmode="decimal"> mm</div>
        <div class="radek" id="kapRZakryti"><label for="kapZakryti">Schovat pod povrch</label><input id="kapZakryti" value="0" inputmode="decimal"> mm</div>
        <div class="radek"><label for="kapUhel">Natočení</label><input id="kapUhel" value="0" inputmode="decimal"> °</div>
        <label class="zaskrt" id="kapRSkrz"><input type="checkbox" id="kapSkrz"> <span id="kapSkrzText">Průchod skrz</span></label>
        <label class="zaskrt" id="kapRSrouby"><input type="checkbox" id="kapSrouby" checked> I díry na šrouby</label>`,
      pripravit(r) {
        rezim = r;
        $('kapNadpis').textContent = r === 'kapsaDil' ? '🧲 Kapsa na díl' : '🔌 Otvor na kabel nebo konektor';
        const sk = r === 'kapsaDil' ? DILY : OTVORY, id = posledni[r];
        $('kapSkupina').innerHTML = M.volbyHtml(sk.map(k => [k, M.SKUPINY_VYROBKU[k]]), M.VYROBKY[id].skupina);
        naplnVyrobky(id);
        const v = M.mojeVule();
        $('kapVule').value = M.mm(v != null ? v : 0.15, 2);
      },
      spocti(m) {
        const w = vyrobek(), tl = m.tloustka(), c = (id, popis, min, max) => M.cisloPole(id, popis, min, max);
        if (!(tl > 0.05)) return { nejde: true, info: '', varovani: ['tady je díra nebo okraj – posuň místo na plochu'] };
        const p = { vyrobek: $('kapVyrobek').value, ulozeni: $('kapUlozeni').value, vule: c('kapVule', 'Vůle', 0, 2), srouby: $('kapSrouby').checked, poloha: je('kapRPoloha') ? $('kapPoloha').value : 'stojato' };
        if (je('kapRPrumer')) p.prumer = c('kapPrumer', 'Průměr', 0.5, 500);
        if (je('kapRDelka')) { p.delka = c('kapDelka', 'Délka', 0.5, 1000); p.sirka = c('kapSirka', 'Šířka', 0.5, 1000); p.zaobleni = c('kapRohy', 'Zaoblení', 0, 200); }
        if (je('kapRDil')) p.delkaDilu = c('kapDil', 'Délka tyčky', 1, 1000);
        if (je('kapRZakryti')) p.zakryti = c('kapZakryti', 'Schovat pod povrch', 0, 50);
        if (je('kapRHloubka') && $('kapHloubka').value.trim()) p.hloubka = c('kapHloubka', 'Hloubka', 0.2, 500);
        const skrz = je('kapRSkrz') && $('kapSkrz').checked, otvor = w.h === 0, varovani = [];
        if (otvor && skrz) p.hloubka = tl + 0.5;
        let r = M.rozmeryKapsy(M.normalizujParamDilu('kapsa', p));
        if (!otvor && skrz && !r.lezi) { p.pruchod = Math.max(0, tl - r.h - r.zakryti + 0.5); r = M.rozmeryKapsy(M.normalizujParamDilu('kapsa', p)); }
        const uhel = c('kapUhel', 'Natočení', -360, 360), hl = r.zakryti + r.h, dno = tl - hl;
        const u = M.dilNaPlose('kapsa', p, { bod: m.bod(), normala: m.normala, uhel }, { role: 'dira', nazev: otvor ? 'Otvor – ' + w.nazev : 'Kapsa – ' + w.nazev });
        if (!(otvor && skrz)) {
          if (dno < 0.05) varovani.push(`projde skrz – materiálu je tu jen ${M.mm(tl, 1)} mm`);
          else if (dno < 0.8 && !skrz) varovani.push(`pod dnem zbude jen ${M.mm(dno, 1)} mm`);
        } else if (tl > 6 && w.skupina !== 'kabel' && !w.vlastni) varovani.push(`stěna má ${M.mm(tl, 1)} mm – konektory a vypínače drží v tenké stěně (do 3 mm)`);
        // vejde se do plochy? body obrysu v osách plochy
        const [A, B] = r.lezi ? [r.delka / 2, r.R] : r.tvar === 'obdelnik' ? [r.a / 2, r.b / 2] : [r.R, r.R], f = uhel * Math.PI / 180, kulaty = r.tvar !== 'obdelnik' && !r.lezi;
        const kraj = kulaty ? m.odKraje() - A : Math.min(...[[A, B], [-A, B], [A, -B], [-A, -B], [A, 0], [-A, 0], [0, B], [0, -B]].map(([x, y]) => m.odKraje(m.x + x * Math.cos(f) - y * Math.sin(f), m.y + x * Math.sin(f) + y * Math.cos(f))));
        if (kraj < 0) varovani.push('přesahuje okraj plochy'); else if (kraj < 0.8) varovani.push(`ke kraji zbývá jen ${M.mm(kraj, 1)} mm`);
        if (r.zakryti > 0) varovani.push('zavřená dutina: tisk zastav ve výšce stropu a díl vlož');
        const cc = x => M.mm(x, 2), rozm = r.lezi ? `${cc(r.delka)} × ${cc(2 * r.R)}` : r.tvar === 'obdelnik' ? `${cc(r.a)} × ${cc(r.b)}` : r.tvar === 'sestihran' ? `klíč ${cc(r.klic)}` : `⌀ ${cc(2 * r.R)}`;
        return { duchy: [u], uzel: u, varovani, info: `Otvor ${rozm} mm, hloubka ${M.mm(Math.min(hl, tl), 1)} mm` + (M.mojeVule() != null ? ' · vůle z kalibrace' : '') };
      },
      pridej(v, m) {
        const r = M.sloucitDoTelesa(M.app.dok, m.id, [v.uzel]);
        return { dok: r.dok, vyber: [r.id], popis: v.uzel.nazev };
      },
    });
    function naplnVyrobky(id) {
      const sk = $('kapSkupina').value, vse = Object.entries(M.VYROBKY).filter(([, w]) => w.skupina === sk);
      $('kapVyrobek').innerHTML = M.volbyHtml(vse.map(([k, w]) => [k, w.nazev]), vse.some(([k]) => k === id) ? id : vse[0][0]);
      zmenaVyrobku();
    }
    function zmenaVyrobku() {
      const w = vyrobek(), v = !!w.vlastni, kruh = w.tvar === 'kruh';
      posledni[rezim] = $('kapVyrobek').value;
      const videt = { kapRPrumer: v && w.tvar !== 'obdelnik', kapRDelka: v && w.tvar === 'obdelnik', kapRSirka: v && w.tvar === 'obdelnik', kapRRohy: v && w.tvar === 'obdelnik', kapRPoloha: kruh && (w.delka > 0 || v) && rezim === 'kapsaDil', kapRSrouby: !!w.srouby };
      for (const [k, x] of Object.entries(videt)) $(k).hidden = !x;
      $('kapUlozeni').value = w.tesne ? 'tesne' : 'volne';
      $('kapSkrz').checked = w.h === 0 || (v && rezim === 'otvorDil');
      $('kapSkrzText').textContent = w.h === 0 ? 'Skrz celou stěnu' : w.skupina === 'lozisko' ? 'Průchod pro hřídel skrz' : w.skupina === 'matice' ? 'Díra pro šroub skrz' : 'Malá díra skrz (na vytlačení)';
      $('kapHloubka').value = '';
      zmenaPolohy();
    }
    function zmenaPolohy() {
      const w = vyrobek(), lezi = !$('kapRPoloha').hidden && $('kapPoloha').value === 'nalezato', otvor = w.h === 0;
      $('kapRDil').hidden = !(lezi && (w.skupina === 'tyc' || w.vlastni));
      $('kapRZakryti').hidden = lezi || otvor;
      $('kapRSkrz').hidden = lezi;
      $('kapRHloubka').hidden = otvor && $('kapSkrz').checked;
      $('kapHloubka').placeholder = w.vlastni ? '5' : lezi ? 'půlka' : 'auto';
    }
    // dřív než společný posluchač panelu (ten je na okně, sem událost dorazí první)
    $('kapSkupina').addEventListener('change', () => naplnVyrobky());
    $('kapVyrobek').addEventListener('change', zmenaVyrobku);
    for (const i of ['kapPoloha', 'kapSkrz']) $(i).addEventListener('change', zmenaPolohy);
    M.otevriKapsu = r => N.spust(r || 'kapsaDil');
    M.kapsaStav = N.stav;
  };
})(MDL);
