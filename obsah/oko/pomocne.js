/* Oko – drobní pomocníci pro stavbu DOM sdílení všemi moduly stránky. */
(function (root) {
'use strict';

/* Překlad textu mimo DOM (plátno, skládané věty); v DOM překládá i18n.js sám. */
function T(s, param) { return root.I18N && root.I18N.t ? root.I18N.t(s, param) : (param ? s.replace(/\{(\w+)\}/g, (_, k) => param[k]) : s); }

/* Číslo podle jazyka stránky (desetinná čárka v češtině). */
function cislo(x, mist) {
  const v = { minimumFractionDigits: mist || 0, maximumFractionDigits: mist || 0 };
  return root.I18N && root.I18N.cislo ? root.I18N.cislo(x, v) : x.toLocaleString('cs-CZ', v);
}

function h(tag, a) {
  const e = document.createElement(tag);
  if (a) for (const k in a) {
    const v = a[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'style') e.style.cssText = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v;
    else e.setAttribute(k, v);
  }
  for (let i = 2; i < arguments.length; i++) {
    const d = arguments[i];
    if (Array.isArray(d)) d.forEach(x => { if (x != null && x !== false) e.append(x); });
    else if (d != null && d !== false) e.append(d);
  }
  return e;
}

/* Posuvník s popiskem a hodnotou. volby: { nazev, od, do, krok, hodnota, format(v) → text, naZmenu(v), titulek } */
function posuvnik(v) {
  const vystup = h('output');
  const vstup = h('input', { type: 'range', min: v.od, max: v.do, step: v.krok || 1, value: v.hodnota, 'aria-label': v.nazev, title: v.titulek });
  const ukaz = () => { vystup.textContent = v.format ? v.format(+vstup.value) : vstup.value; };
  vstup.addEventListener('input', () => { ukaz(); if (v.naZmenu) v.naZmenu(+vstup.value); });
  ukaz();
  const e = h('label', { class: 'posuvnik' + (v.trida ? ' ' + v.trida : '') }, h('span', { text: v.nazev }), vstup, vystup);
  e.nastav = x => { vstup.value = x; ukaz(); };
  e.hodnota = () => +vstup.value;
  e.vstup = vstup;
  return e;
}

/* Přepínač z tlačítek. polozky: [[id, text, titulek?]…] */
function prepinac(polozky, aktivni, naZmenu, popis) {
  const e = h('div', { class: 'prepinac', role: 'group', 'aria-label': popis });
  const nastav = id => { e.querySelectorAll('button').forEach(b => { const a = b.dataset.id === String(id); b.classList.toggle('aktivni', a); b.setAttribute('aria-pressed', a); }); };
  for (const p of polozky) e.append(h('button', { type: 'button', text: p[1], title: p[2], data: { id: p[0] }, onclick: () => { nastav(p[0]); naZmenu(p[0]); } }));
  nastav(aktivni);
  e.nastav = nastav;
  return e;
}

/* Plátno, které drží ostrost na HiDPI: vrátí { platno, ctx, w, h } v CSS pixelech, překreslí při změně velikosti. */
function platno(rodic, kresli) {
  const c = h('canvas', { class: 'oko-platno' });
  rodic.append(c);
  const stav = { platno: c, ctx: c.getContext('2d'), w: 0, h: 0, dpr: 1 };
  const zmer = () => {
    const w = rodic.clientWidth, hh = rodic.clientHeight;
    if (w < 2 || hh < 2) return;
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    stav.w = w; stav.h = hh; stav.dpr = dpr;
    c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr);
    stav.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    kresli(stav);
  };
  new ResizeObserver(zmer).observe(rodic);
  stav.prekresli = () => { if (stav.w) { stav.ctx.setTransform(stav.dpr, 0, 0, stav.dpr, 0, 0); kresli(stav); } else zmer(); };
  return stav;
}

/* Barva z proměnné CSS (pro kreslení na plátno v barvách tématu). */
function barva(nazev, vychozi) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nazev).trim();
  return v || vychozi;
}

/* Připojí děti a vynechá prázdné (Element.append by z null udělal text „null“). */
function pripoj(e) { for (let i = 1; i < arguments.length; i++) { const d = arguments[i]; if (d != null && d !== false) e.append(d); } return e; }

root.OKO_POM = { T, cislo, h, posuvnik, prepinac, platno, barva, pripoj };
})(typeof self !== 'undefined' ? self : this);
