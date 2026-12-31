/* Půdorys a rozvody – moje projekty (IndexedDB) a galerie šablon.
   Rozpracovaný projekt zůstává v localStorage 'webapp_pudorys' (čte ho i stránka Elektroinstalace). */
(function () {
'use strict';
const U = window.PUDORYS, J = window.PUDJADRO, { SABLONY } = window.PUDSABLONY;
const { esc } = J, { $ } = U;
const DB = 'webapp_pudorys_projekty';
let db = null;
function otevriDb() {
  if (db) return db;
  db = new Promise((ok, chyba) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('projekty', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; chyba(r.error); };
  });
  return db;
}
async function akce(rezim, fn) {
  const d = await otevriDb();
  return new Promise((ok, chyba) => { const t = d.transaction('projekty', rezim), r = fn(t.objectStore('projekty')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => chyba(t.error); });
}
/* Malý náhled: stěny všech místností prvního patra jako jednoduché SVG. */
function nahled(x) {
  const p = x.patra.find(q => q.steny.length); if (!p) return '';
  const G = J.geometrie(p, 0), r = v => Math.round(v), cesta = P => 'M' + P.map(q => r(q.x) + ' ' + r(q.y)).join('L') + 'Z';
  const vse = [].concat(...Object.values(G.st).map(g => g.poly)), b = U.boxBodu(vse), o = Math.max(b[2] - b[0], b[3] - b[1]) * 0.05;
  const otvory = p.otvory.map(q => { const g = G.st[q.stena]; return g ? `<path d="${cesta([[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, c]) => J.bodSteny(g, q.pos + a * q.sirka / 2, c * g.t / 2)))}" fill="${q.typ === 'okno' ? '#9cc4f5' : '#fff'}"/>` : ''; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(b[0] - o)} ${r(b[1] - o)} ${r(b[2] - b[0] + 2 * o)} ${r(b[3] - b[1] + 2 * o)}">${G.mistnosti.map(m => `<path d="${cesta(m.rohy)}" fill="#f1f4f8"/>`).join('')}${Object.values(G.st).map(g => `<path d="${cesta(g.poly)}" fill="#59636e"/>`).join('')}${otvory}</svg>`;
}
async function uloz(x) {
  if (x.netknuty) return;
  let plocha = 0; x.patra.forEach((p, pi) => J.geometrie(p, pi).mistnosti.forEach(m => { plocha += m.plocha; }));
  const z = { id: x.id, nazev: x.nazev || 'Projekt', cas: Date.now(), plocha, pater: x.patra.length, nahled: nahled(x), data: JSON.stringify(x) };
  try { await akce('readwrite', s => s.put(z)); } catch (e) { console.warn('Projekt se nepodařilo uložit do databáze', e); }
}
const seznam = async () => { try { return (await akce('readonly', s => s.getAll()) || []).sort((a, b) => b.cas - a.cas); } catch { return []; } };
async function vykresliMoje() {
  const el = $('#projMoje'), S = await seznam();
  el.innerHTML = S.length ? S.map(z => `<div class="sablona" data-id="${esc(z.id)}"><button class="obr" data-co="otevri" title="Otevřít" style="border:0;padding:0;cursor:pointer">${z.nahled}</button><div class="radek"><b data-i18n="ne">${esc(z.nazev)}</b></div><small>${J.fmtM2(z.plocha)} · ${new Date(z.cas).toLocaleDateString('cs-CZ')}${z.id === U.proj.id ? ' · otevřený' : ''}</small><div class="radek"><button class="cip" data-co="otevri">Otevřít</button><button class="cip" data-co="kopie" title="Kopie">⧉</button><button class="cip" data-co="smaz" title="Smazat">🗑</button></div></div>`).join('')
    : '<p class="info">Zatím tu nic není. Projekt se sem uloží po první úpravě.</p>';
}
$('#projMoje').addEventListener('click', async e => {
  const b = e.target.closest('[data-co]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id, z = (await seznam()).find(q => q.id === id); if (!z) return;
  if (b.dataset.co === 'smaz') {
    if (!await Dialog.potvrd('Smazat projekt „' + z.nazev + '“ z tohoto prohlížeče?')) return;
    await akce('readwrite', s => s.delete(id)); vykresliMoje(); return;
  }
  const x = JSON.parse(z.data);
  if (b.dataset.co === 'kopie') { x.id = J.noveId('proj') + Date.now().toString(36); x.nazev = z.nazev + ' (kopie)'; await uloz(x); vykresliMoje(); return; }
  if (id === U.proj.id) { $('#oknoProjekty').close(); return; }
  await otevriProjekt(x); $('#oknoProjekty').close();
});
/* Dosavadní projekt nejdřív uložit, pak přepnout. */
async function otevriProjekt(x) { await uloz(U.proj); U.nactiProjekt(x); }
let maNahledy = false;
function otevri(kam) {
  if (!maNahledy) {
    maNahledy = true;
    $('#projSablony').innerHTML = SABLONY.map((s, i) => `<button class="sablona" data-i="${i}"><span class="obr">${nahled(s.udelej()) || '<span style="font-size:34px">📄</span>'}</span><b>${esc(s.nazev)}</b><small>${esc(s.popis)}</small></button>`).join('');
  }
  $('#oknoProjekty').showModal(); vykresliMoje().then(() => { if (kam === 'moje') $('#projMoje').previousElementSibling.scrollIntoView(); });
}
$('#projSablony').addEventListener('click', async e => {
  const b = e.target.closest('[data-i]'); if (!b) return;
  const x = SABLONY[+b.dataset.i].udelej(); x.id = J.noveId('proj') + Date.now().toString(36); x.netknuty = true;
  await otevriProjekt(x); $('#oknoProjekty').close();
});
window.PUDPROJEKTY = { uloz, otevri, seznam, nahled, otevriProjekt };
})();
