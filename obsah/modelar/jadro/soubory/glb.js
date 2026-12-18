/* Modelář 3D – binární glTF 2.0 (.glb) bez knihoven (bez DOM, jde v node).
   Zápis: jeden soubor s blokem JSON a BIN; každé těleso je uzel s vlastní sítí,
   barevné těleso má jednu primitivu na barvu (materiál pojmenovaný hex barvou,
   sdílený mezi tělesy). glTF má osu Y nahoru a metry, Modelář Z nahoru a milimetry:
   vrcholy zůstávají v mm se Z nahoru a převod dělá matice kořenového uzlu
   (otočení + měřítko 0,001) – prohlížeče ukážou model vzpřímeně a ve správné
   velikosti a čtení vlastního souboru je bezeztrátové. Normály se zlomem
   (M.geometrieProZobrazeni), vrcholy se stejnou normálou se sdílejí.
   Čtení: GLB (i textový .gltf s vloženými daty), výchozí scéna, uzly s maticí
   i TRS, primitivy z trojúhelníků (i pás a vějíř), accessory s krokem, normalizací
   i řídké, buffery z bloku BIN a z data URI. Barva z baseColorFactor materiálu
   (lineární → sRGB) a z barev vrcholů COLOR_0; textury se neberou. Každý uzel se
   sítí je jeden objekt ve světě Modeláře (mm, Z nahoru) se svařenými vrcholy. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const MAGIC = 0x46546C67, BLOK_JSON = 0x4E4F534A, BLOK_BIN = 0x004E4942;   // „glTF“, „JSON“, „BIN\0“
  const VYCHOZI_BARVA = '#8e9aa8';
  // stejné stropy jako u STL a 3MF: 300 MB a 8 milionů trojúhelníků – víc prohlížeč stejně neunese
  const MAX_BAJTU = 300e6, MAX_TROJ = 8e6, MAX_HLOUBKA = 500, MAX_UZLU = 1e6, MAX_TELES = 20000;
  // Modelář (mm, Z nahoru) → glTF (m, Y nahoru): [x, y, z] → [x, z, −y] · 0,001 (matice po sloupcích)
  const DO_GLTF = [0.001, 0, 0, 0, 0, 0, -0.001, 0, 0, 0.001, 0, 0, 0, 0, 0, 1];
  // glTF → Modelář: [x, y, z] → [x, −z, y] · 1000
  const Z_GLTF = [1000, 0, 0, 0, 0, 0, 1000, 0, 0, -1000, 0, 0, 0, 0, 0, 1];
  const SLOZEK = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const BAJTU = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const NORMA = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 };
  const MALY_KONEC = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

  /** Chyba s českým textem pro uživatele (značka glb: nejde o pád programu). */
  const chyba = text => Object.assign(new Error(text), { glb: true });
  const objekt = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const cele = x => Number.isInteger(x) && x >= 0;
  const zarovnej = n => (n + 3) & ~3;
  const zkrat = s => { s = String(s); return s.length > 60 ? s.slice(0, 57) + '…' : s; };

  // --- barvy: glTF má činitel barvy v lineárním prostoru, Modelář hex v sRGB
  const doLin = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const doSrgb = l => l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  const hex2 = x => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0');
  const hexZLin = (r, g, b) => '#' + hex2(doSrgb(r)) + hex2(doSrgb(g)) + hex2(doSrgb(b));
  const platnaBarva = b => typeof b === 'string' && /^#[0-9a-f]{6}$/i.test(b) ? b.toLowerCase() : VYCHOZI_BARVA;
  function linZHex(b) {
    const c = parseInt(b.slice(1), 16);
    return [c >> 16 & 255, c >> 8 & 255, c & 255].map(x => +doLin(x / 255).toFixed(7));
  }

  // ------------------------------------------------------------------ zápis

  /** Typované pole jako bajty v pořadí little-endian (jak je chce glTF). */
  function doBajtu(pole) {
    const b = new Uint8Array(pole.buffer, pole.byteOffset, pole.byteLength);
    if (MALY_KONEC || pole.BYTES_PER_ELEMENT === 1) return b;
    const k = pole.BYTES_PER_ELEMENT, o = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i += k) for (let j = 0; j < k; j++) o[i + j] = b[i + k - 1 - j];
    return o;
  }

  /** Primitivy jednoho tělesa: [{mat, poz, nor, idx}] – jedna na materiál, vrcholy jen ty, které používá.
      Zdegenerované trojúhelníky (stejný vrchol dvakrát, nulová plocha) se vynechají. */
  function primitivyObjektu(o, uhel, material) {
    const sit = o && o.sit;
    if (!sit || !sit.poz || !sit.idx) return [];
    const nazev = String(o.nazev || 'objekt');
    const p = sit.poz instanceof Float32Array ? sit.poz : Float32Array.from(sit.poz);
    const t = sit.idx, nv = Math.floor(p.length / 3), vsech = Math.floor(t.length / 3);
    const idx = new Uint32Array(vsech * 3), puvodni = new Uint32Array(vsech);
    let nt = 0;
    for (let f = 0; f < vsech; f++) {
      const a = t[f * 3], b = t[f * 3 + 1], c = t[f * 3 + 2];
      if (!(a >= 0 && a < nv && b >= 0 && b < nv && c >= 0 && c < nv)) throw chyba(`GLB: těleso „${nazev}“ má trojúhelník s neexistujícím vrcholem`);
      if (a === b || b === c || a === c) continue;
      const A = a * 3, B = b * 3, C = c * 3;
      const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2];
      const vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
      const d = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      if (!isFinite(d)) throw chyba(`GLB: těleso „${nazev}“ má neplatné souřadnice (NaN nebo nekonečno)`);
      if (d === 0) continue;
      idx[nt * 3] = a; idx[nt * 3 + 1] = b; idx[nt * 3 + 2] = c;
      puvodni[nt++] = f;
    }
    if (!nt) return [];
    const troj = nt === vsech ? idx : idx.subarray(0, nt * 3);
    // normály v rozích: průměr přes sousední stěny do úhlu zlomu (ostré hrany zůstanou ostré), jinak ploché
    let rohy = null;
    if (uhel > 0 && typeof M.geometrieProZobrazeni === 'function' && typeof THREE !== 'undefined') {
      const g = M.geometrieProZobrazeni({ poz: p, idx: troj }, uhel);
      rohy = g.attributes.normal.array;
      g.dispose();
    }
    // trojúhelníky po materiálech (pořadí materiálů podle prvního výskytu)
    let skupiny;
    if (o.barvyTroj && o.paleta) {
      // materiál se zakládá až při prvním použití (nepoužité barvy palety do souboru nepatří)
      const zPalety = new Int32Array(o.paleta.length).fill(-1), matTroj = new Int32Array(nt), pocty = new Map();
      let vychozi = -1;
      for (let f = 0; f < nt; f++) {
        const b = o.barvyTroj[puvodni[f]];
        let m;
        if (b >= 0 && b < zPalety.length) m = zPalety[b] >= 0 ? zPalety[b] : (zPalety[b] = material(o.paleta[b]));
        else m = vychozi >= 0 ? vychozi : (vychozi = material(o.barva));     // index mimo paletu: barva tělesa
        matTroj[f] = m;
        pocty.set(m, (pocty.get(m) || 0) + 1);
      }
      skupiny = [...pocty].map(([mat, pocet]) => ({ mat, troj: new Uint32Array(pocet), n: 0 }));
      const kde = new Map(skupiny.map(s => [s.mat, s]));
      for (let f = 0; f < nt; f++) { const s = kde.get(matTroj[f]); s.troj[s.n++] = f; }
    } else skupiny = [{ mat: material(o.barva), troj: null, n: nt }];

    // vrchol sítě → řetěz výstupních vrcholů (stejná poloha, různé normály)
    const prvni = new Int32Array(nv).fill(-1);
    return skupiny.map(s => {
      const rohu = s.n * 3;
      const vp = new Float32Array(rohu * 3), vn = new Float32Array(rohu * 3), vi = new Uint32Array(rohu), dalsi = new Int32Array(rohu);
      let n = 0;
      for (let q = 0; q < s.n; q++) {
        const f = s.troj ? s.troj[q] : q;
        let sx = 0, sy = 0, sz = 0, mamStenu = false;
        for (let k = 0; k < 3; k++) {
          const v = troj[f * 3 + k], r = (f * 3 + k) * 3;
          let nx = 0, ny = 0, nz = 0, d = 0;
          if (rohy) { nx = rohy[r]; ny = rohy[r + 1]; nz = rohy[r + 2]; d = Math.hypot(nx, ny, nz); }
          if (!(d > 0.5)) {
            // plochá normála stěny (i jako záchrana, kdyby průměrovaná nevyšla)
            if (!mamStenu) {
              const A = troj[f * 3] * 3, B = troj[f * 3 + 1] * 3, C = troj[f * 3 + 2] * 3;
              const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2];
              const vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
              sx = uy * vz - uz * vy; sy = uz * vx - ux * vz; sz = ux * vy - uy * vx;
              mamStenu = true;
            }
            nx = sx; ny = sy; nz = sz; d = Math.hypot(nx, ny, nz);
          }
          nx = Math.fround(nx / d); ny = Math.fround(ny / d); nz = Math.fround(nz / d);
          let j = prvni[v];
          while (j >= 0 && (Math.abs(vn[j * 3] - nx) > 1e-4 || Math.abs(vn[j * 3 + 1] - ny) > 1e-4 || Math.abs(vn[j * 3 + 2] - nz) > 1e-4)) j = dalsi[j];
          if (j < 0) {
            j = n++;
            vp[j * 3] = p[v * 3]; vp[j * 3 + 1] = p[v * 3 + 1]; vp[j * 3 + 2] = p[v * 3 + 2];
            vn[j * 3] = nx; vn[j * 3 + 1] = ny; vn[j * 3 + 2] = nz;
            dalsi[j] = prvni[v]; prvni[v] = j;
          }
          vi[q * 3 + k] = j;
        }
      }
      // další materiál začíná s čistými řetězy
      if (skupiny.length > 1) for (let q = 0; q < s.n; q++) { const f = s.troj[q]; prvni[troj[f * 3]] = prvni[troj[f * 3 + 1]] = prvni[troj[f * 3 + 2]] = -1; }
      // 65535 je v 16bitových indexech vyhrazená hodnota – jen do 65535 vrcholů (nejvyšší index 65534)
      return { mat: s.mat, poz: vp.slice(0, n * 3), nor: vn.slice(0, n * 3), idx: n <= 65535 ? Uint16Array.from(vi) : vi };
    });
  }

  // ------------------------------------------------------------------ čtení

  /** Součin matic 4×4 po sloupcích: a · b. */
  function nasob(a, b) {
    const o = new Array(16);
    for (let s = 0; s < 4; s++) for (let r = 0; r < 4; r++)
      o[s * 4 + r] = a[r] * b[s * 4] + a[4 + r] * b[s * 4 + 1] + a[8 + r] * b[s * 4 + 2] + a[12 + r] * b[s * 4 + 3];
    return o;
  }

  /** Místní matice uzlu: `matrix`, jinak posun · otočení (kvaternion) · měřítko; bez údajů null (jednotková). */
  function maticeUzlu(u) {
    const cisla = (x, n) => Array.isArray(x) && x.length === n && x.every(v => typeof v === 'number' && isFinite(v));
    if (u.matrix !== undefined) {
      if (!cisla(u.matrix, 16)) throw chyba('GLB je poškozený (neplatná matice uzlu)');
      return u.matrix;
    }
    if (u.translation === undefined && u.rotation === undefined && u.scale === undefined) return null;
    if ((u.translation !== undefined && !cisla(u.translation, 3)) || (u.rotation !== undefined && !cisla(u.rotation, 4)) || (u.scale !== undefined && !cisla(u.scale, 3)))
      throw chyba('GLB je poškozený (neplatný posun, otočení nebo měřítko uzlu)');
    const t = u.translation || [0, 0, 0], s = u.scale || [1, 1, 1];
    let [x, y, z, w] = u.rotation || [0, 0, 0, 1];
    const d = Math.hypot(x, y, z, w);
    if (d > 0) { x /= d; y /= d; z /= d; w /= d; } else { x = y = z = 0; w = 1; }
    return [
      (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
      2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
      2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
      t[0], t[1], t[2], 1];
  }

  /** Rozebere soubor na { json, bin }: GLB (hlavička + bloky) nebo textový .gltf (jen JSON). */
  function rozeber(u8) {
    let jsonBajty = null, bin = null;
    const jeGlb = u8.length >= 4 && u8[0] === 0x67 && u8[1] === 0x6C && u8[2] === 0x54 && u8[3] === 0x46;
    if (!jeGlb) {
      // textový .gltf začíná složenou závorkou (případně za BOM a mezerami)
      let i = u8.length >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF ? 3 : 0;
      while (i < u8.length && (u8[i] === 0x20 || u8[i] === 0x09 || u8[i] === 0x0A || u8[i] === 0x0D)) i++;
      if (u8[i] !== 0x7B) throw chyba(u8.length < 12 ? 'soubor není GLB (je příliš krátký)' : 'soubor není GLB (chybí hlavička „glTF“)');
      jsonBajty = u8.subarray(i);
    } else {
      if (u8.length < 12) throw chyba('GLB je zkrácený (chybí hlavička)');
      const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      const verze = d.getUint32(4, true), delka = d.getUint32(8, true);
      if (verze !== 2) throw chyba(`GLB verze ${verze} neumím (jen glTF 2.0)`);
      if (delka > u8.length) throw chyba(`GLB je zkrácený (má mít ${delka} bajtů, soubor jich má ${u8.length})`);
      if (delka < 20) throw chyba('GLB je poškozený (chybí blok JSON)');
      for (let o = 12, prvniBlok = true; o + 8 <= delka; prvniBlok = false) {
        const n = d.getUint32(o, true), typ = d.getUint32(o + 4, true);
        if (n > delka - o - 8) throw chyba('GLB je poškozený (blok dat přesahuje konec souboru)');
        if (prvniBlok) {
          if (typ !== BLOK_JSON) throw chyba('GLB je poškozený (první blok není JSON)');
          jsonBajty = u8.subarray(o + 8, o + 8 + n);
        } else if (typ === BLOK_BIN && !bin) bin = u8.subarray(o + 8, o + 8 + n);
        o += 8 + n;                                   // neznámé bloky se přeskakují
      }
    }
    let json;
    try { json = JSON.parse(new TextDecoder('utf-8', { fatal: false }).decode(jsonBajty)); }
    catch (e) { throw chyba('GLB je poškozený (popis modelu není platný JSON)'); }
    if (!objekt(json)) throw chyba('GLB je poškozený (popis modelu není objekt JSON)');
    return { json, bin };
  }

  /** Vložená data bufferu z data URI (base64). */
  function zDataUri(uri) {
    const carka = uri.indexOf(',');
    if (carka < 0 || !/;base64$/i.test(uri.slice(0, carka))) throw chyba('GLB: vložená data umím jen v kódování base64');
    let s;
    try {
      const telo = uri.slice(carka + 1);
      s = typeof atob === 'function' ? atob(telo) : Buffer.from(telo, 'base64').toString('latin1');
    } catch (e) { throw chyba('GLB je poškozený (neplatná vložená data base64)'); }
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }

  /** Čtečka jednoho souboru: accessory, sítě meshů, barvy materiálů. */
  function ctecka(json, bin, maxTroj) {
    const seznam = k => Array.isArray(json[k]) ? json[k] : [];
    const accessory = seznam('accessors'), pohledy = seznam('bufferViews'), buffery = seznam('buffers');
    const meshe = seznam('meshes'), materialy = seznam('materials');
    const moc = (ceho, strop = maxTroj) => chyba(`GLB má příliš mnoho ${ceho} (víc než ${+(strop / 1e6).toFixed(3)} milionů)`);
    const dataBufferu = new Map(), sitMeshu = new Map(), barvyMat = new Map();
    const paleta = [], kdeBarva = new Map();          // společná paleta souboru: index → hex
    const barva = h => { let i = kdeBarva.get(h); if (i === undefined) { i = paleta.length; paleta.push(h); kdeBarva.set(h, i); } return i; };
    let presnych = 0;

    function buffer(i) {
      if (dataBufferu.has(i)) return dataBufferu.get(i);
      const b = buffery[i];
      if (!cele(i) || !objekt(b)) throw chyba('GLB je poškozený (odkaz na neexistující buffer)');
      let data;
      if (b.uri === undefined || b.uri === null) {
        if (!bin) throw chyba('GLB je poškozený (chybí binární blok s daty)');
        data = bin;
      } else if (typeof b.uri === 'string' && /^data:/i.test(b.uri)) data = zDataUri(b.uri);
      else throw chyba(`soubor odkazuje na externí data (${zkrat(b.uri)}) – ulož model jako jeden soubor .glb s vloženými daty`);
      if (cele(b.byteLength) && b.byteLength < data.length) data = data.subarray(0, b.byteLength);
      dataBufferu.set(i, data);
      return data;
    }

    /** bufferView → DataView přes jeho bajty (s kontrolou mezí) a krok. */
    function pohled(i) {
      const v = pohledy[i];
      if (!cele(i) || !objekt(v)) throw chyba('GLB je poškozený (odkaz na neexistující bufferView)');
      if (objekt(v.extensions) && (v.extensions.EXT_meshopt_compression || v.extensions.KHR_meshopt_compression))
        throw chyba('komprimovaný GLB (meshopt) neumím – ulož ho bez komprese');
      const data = buffer(v.buffer), od = v.byteOffset === undefined ? 0 : v.byteOffset, delka = v.byteLength;
      if (!cele(od) || !cele(delka) || od + delka > data.length) throw chyba('GLB je poškozený (bufferView sahá mimo buffer)');
      if (v.byteStride !== undefined && !cele(v.byteStride)) throw chyba('GLB je poškozený (neplatný krok bufferView)');
      return { dv: new DataView(data.buffer, data.byteOffset + od, delka), delka, krok: v.byteStride || 0 };
    }

    const ctiSlozku = (dv, ct) => ct === 5126 ? o => dv.getFloat32(o, true) : ct === 5123 ? o => dv.getUint16(o, true) : ct === 5125 ? o => dv.getUint32(o, true)
      : ct === 5121 ? o => dv.getUint8(o) : ct === 5122 ? o => dv.getInt16(o, true) : o => dv.getInt8(o);

    /** Accessor → { pocet, slozek, data }: indexy jako Uint32Array, ostatní Float32Array
        (celá čísla s `normalized` – nebo vždy s `normuj` – převedená na 0–1 / −1–1). */
    function accessor(i, co, indexy = false, normuj = false) {
      const a = accessory[i];
      if (!cele(i) || !objekt(a)) throw chyba(`GLB je poškozený (${co}: odkaz na neexistující accessor)`);
      const slozek = SLOZEK[a.type], ct = a.componentType, vel = BAJTU[ct], pocet = a.count;
      if (!slozek || !vel || !cele(pocet)) throw chyba(`GLB je poškozený (${co}: neplatný accessor)`);
      // 8 milionů trojúhelníků = nejvýš 24 milionů indexů i vrcholů
      if (pocet > maxTroj * 3) throw indexy ? moc('trojúhelníků') : moc('vrcholů', maxTroj * 3);
      const prvek = vel * slozek, delitel = ct !== 5126 && (a.normalized === true || normuj) ? NORMA[ct] : 0;
      const hodnota = delitel ? x => Math.max(x / delitel, -1) : x => x;
      const mimo = () => chyba(`GLB je poškozený (${co}: data accessoru leží mimo buffer)`);
      let data = null;
      if (a.bufferView !== undefined) {
        const { dv, delka, krok } = pohled(a.bufferView);
        const posun = a.byteOffset === undefined ? 0 : a.byteOffset, k = krok || prvek;
        if (!cele(posun) || k < prvek) throw chyba(`GLB je poškozený (${co}: neplatný posun nebo krok dat)`);
        if (pocet && posun + (pocet - 1) * k + prvek > delka) throw mimo();
        data = indexy ? new Uint32Array(pocet * slozek) : new Float32Array(pocet * slozek);
        const cti = ctiSlozku(dv, ct);
        for (let j = 0, q = 0; j < pocet; j++) for (let c = 0, o = posun + j * k; c < slozek; c++, o += vel) data[q++] = hodnota(cti(o));
      } else data = indexy ? new Uint32Array(pocet * slozek) : new Float32Array(pocet * slozek);   // bez dat = samé nuly (základ řídkého)
      if (a.sparse !== undefined) {
        // řídký accessor: vybrané prvky přepsané hodnotami z jiného místa
        const s = a.sparse, si = objekt(s) && s.indices, sv = objekt(s) && s.values;
        if (!objekt(si) || !objekt(sv) || !cele(s.count) || s.count > pocet || ![5121, 5123, 5125].includes(si.componentType))
          throw chyba(`GLB je poškozený (${co}: neplatný řídký accessor)`);
        const pi = pohled(si.bufferView), pv = pohled(sv.bufferView), vi = BAJTU[si.componentType];
        const oi = si.byteOffset === undefined ? 0 : si.byteOffset, ov = sv.byteOffset === undefined ? 0 : sv.byteOffset;
        if (!cele(oi) || !cele(ov) || oi + s.count * vi > pi.delka || ov + s.count * prvek > pv.delka) throw mimo();
        const ctiI = ctiSlozku(pi.dv, si.componentType), ctiV = ctiSlozku(pv.dv, ct);
        for (let j = 0; j < s.count; j++) {
          const kam = ctiI(oi + j * vi);
          if (kam >= pocet) throw chyba(`GLB je poškozený (${co}: řídký accessor ukazuje mimo data)`);
          for (let c = 0; c < slozek; c++) data[kam * slozek + c] = hodnota(ctiV(ov + (j * slozek + c) * vel));
        }
      }
      return { pocet, slozek, data, maData: a.bufferView !== undefined || a.sparse !== undefined };
    }

    /** Barva materiálu jako lineární [r, g, b], nebo null (primitiva bez materiálu). */
    function barvaMaterialu(i) {
      if (i === undefined || i === null) return null;
      if (barvyMat.has(i)) return barvyMat.get(i);
      const m = materialy[i];
      let b = null;
      if (objekt(m)) {
        const pbr = objekt(m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {};
        const stary = objekt(m.extensions) && objekt(m.extensions.KHR_materials_pbrSpecularGlossiness) ? m.extensions.KHR_materials_pbrSpecularGlossiness : {};
        const f = pbr.baseColorFactor !== undefined ? pbr.baseColorFactor : stary.diffuseFactor;
        b = Array.isArray(f) && f.length >= 3 && f.slice(0, 3).every(x => typeof x === 'number' && isFinite(x)) ? f.slice(0, 3).map(x => Math.max(0, Math.min(1, x))) : [1, 1, 1];
      }
      barvyMat.set(i, b);
      return b;
    }

    /** Síť meshe v jeho vlastních souřadnicích: { poz, idx, barvy (index do palety po trojúhelnících, −1 = bez barvy) }.
        Všechny primitivy z trojúhelníků dohromady, jen vrcholy, které trojúhelníky používají. */
    function sitMeshe(i) {
      if (sitMeshu.has(i)) return sitMeshu.get(i);
      const mesh = meshe[i];
      if (!cele(i) || !objekt(mesh)) throw chyba('GLB je poškozený (uzel odkazuje na neexistující síť)');
      const casti = [];
      let vrcholu = 0, trojuhelniku = 0;
      for (const pr of Array.isArray(mesh.primitives) ? mesh.primitives : []) {
        if (!objekt(pr)) continue;
        const rezim = pr.mode === undefined ? 4 : pr.mode;
        if (rezim !== 4 && rezim !== 5 && rezim !== 6) continue;       // body a čáry nejsou těleso
        const atr = objekt(pr.attributes) ? pr.attributes : {};
        const draco = objekt(pr.extensions) && pr.extensions.KHR_draco_mesh_compression;
        if (atr.POSITION === undefined) {
          if (draco) throw chyba('komprimovaný GLB (Draco) neumím – ulož ho bez komprese');
          continue;                                                    // bez poloh není co kreslit
        }
        const P = accessor(atr.POSITION, 'polohy vrcholů');
        if (draco && !P.maData) throw chyba('komprimovaný GLB (Draco) neumím – ulož ho bez komprese');
        if (P.slozek !== 3) throw chyba('GLB je poškozený (polohy vrcholů nejsou trojice čísel)');
        const nv = P.pocet;
        let I = null;
        if (pr.indices !== undefined) {
          I = accessor(pr.indices, 'indexy', true).data;
          for (let j = 0; j < I.length; j++) if (I[j] >= nv) throw chyba('GLB je poškozený (trojúhelník odkazuje mimo vrcholy)');
        }
        const n = I ? I.length : nv, nt = rezim === 4 ? Math.floor(n / 3) : Math.max(0, n - 2);
        if (!nt) continue;
        if ((trojuhelniku += nt) > maxTroj) throw moc('trojúhelníků');
        const t = new Uint32Array(nt * 3), ix = I ? j => I[j] : j => j;
        if (rezim === 4) for (let j = 0; j < nt * 3; j++) t[j] = ix(j);
        else if (rezim === 5) for (let j = 0; j < nt; j++) { t[j * 3] = ix(j); t[j * 3 + 1] = ix(j + 1 + j % 2); t[j * 3 + 2] = ix(j + 2 - j % 2); }   // pás: každý druhý obráceně
        else for (let j = 0; j < nt; j++) { t[j * 3] = ix(j + 1); t[j * 3 + 1] = ix(j + 2); t[j * 3 + 2] = ix(0); }                                 // vějíř kolem prvního vrcholu
        // jen použité vrcholy (soubory často sdílejí jedno pole poloh mezi víc primitivami)
        const novy = new Int32Array(nv).fill(-1);
        let pouzitych = 0;
        for (let j = 0; j < t.length; j++) if (novy[t[j]] < 0) novy[t[j]] = pouzitych++;
        const poz = new Float32Array(pouzitych * 3);
        for (let v = 0; v < nv; v++) if (novy[v] >= 0) { const k = novy[v] * 3; poz[k] = P.data[v * 3]; poz[k + 1] = P.data[v * 3 + 1]; poz[k + 2] = P.data[v * 3 + 2]; }
        // barva: činitel materiálu, s barvami vrcholů jejich průměr na trojúhelníku (× činitel)
        const zaklad = barvaMaterialu(pr.material), barvy = new Int32Array(nt);
        let C = null;
        if (atr.COLOR_0 !== undefined) {
          C = accessor(atr.COLOR_0, 'barvy vrcholů', false, true);
          if ((C.slozek !== 3 && C.slozek !== 4) || C.pocet < nv) C = null;
        }
        if (C) {
          const c = C.data, s = C.slozek, z = zaklad || [1, 1, 1];
          for (let f = 0; f < nt; f++) {
            const a = t[f * 3] * s, b = t[f * 3 + 1] * s, d = t[f * 3 + 2] * s;
            const lin = [0, 1, 2].map(q => Math.max(0, Math.min(1, (c[a + q] + c[b + q] + c[d + q]) / 3 * z[q])) || 0);
            const stejne = [0, 1, 2].every(q => Math.abs(c[a + q] - c[b + q]) < 2e-3 && Math.abs(c[a + q] - c[d + q]) < 2e-3);
            let h = hexZLin(lin[0], lin[1], lin[2]);
            // jednobarevný trojúhelník přesně; přechody zaokrouhlit na 16 úrovní, ať nedají tisíce barev (jako OBJ)
            if (!kdeBarva.has(h) && !(stejne && presnych++ < 1024)) h = '#' + lin.map(x => hex2(Math.round(doSrgb(x) * 15) / 15)).join('');
            barvy[f] = barva(h);
          }
        } else barvy.fill(zaklad ? barva(hexZLin(zaklad[0], zaklad[1], zaklad[2])) : -1);
        for (let j = 0; j < t.length; j++) t[j] = novy[t[j]] + vrcholu;
        casti.push({ poz, idx: t, barvy });
        vrcholu += pouzitych;
      }
      let sit = null;
      if (casti.length === 1) sit = casti[0];
      else if (casti.length) {
        sit = { poz: new Float32Array(vrcholu * 3), idx: new Uint32Array(trojuhelniku * 3), barvy: new Int32Array(trojuhelniku) };
        let ov = 0, ot = 0;
        for (const c of casti) { sit.poz.set(c.poz, ov); sit.idx.set(c.idx, ot); sit.barvy.set(c.barvy, ot / 3); ov += c.poz.length; ot += c.idx.length; }
      }
      sitMeshu.set(i, sit);
      return sit;
    }

    return { sitMeshe, paleta };
  }

  M.glb = {
    /** Je to binární glTF? (magická hlavička „glTF“) */
    jeGlb(bajty) {
      const b = bajty instanceof ArrayBuffer ? new Uint8Array(bajty, 0, Math.min(4, bajty.byteLength)) : bajty;
      return !!b && b.length >= 4 && b[0] === 0x67 && b[1] === 0x6C && b[2] === 0x54 && b[3] === 0x46;
    },

    /** objekty: [{nazev, sit: {poz, idx} (svět, mm, Z nahoru), barva?, barvyTroj?, paleta?}] → Uint8Array (GLB).
        volby: nazev (jméno scény a kořenového uzlu), uhel (zlom normál ve stupních, výchozí 30; 0 = ploché). */
    zapis(objekty, volby = {}) {
      const uhel = volby.uhel === undefined ? 30 : +volby.uhel || 0;
      const materialy = [], kdeMat = new Map();
      const material = b => {
        b = platnaBarva(b);
        let i = kdeMat.get(b);
        if (i === undefined) {
          i = materialy.length; kdeMat.set(b, i);
          materialy.push({ name: b, pbrMetallicRoughness: { baseColorFactor: [...linZHex(b), 1], metallicFactor: 0, roughnessFactor: 0.8 } });
        }
        return i;
      };
      const koren = { name: String(volby.nazev || '').trim() || 'Model', matrix: DO_GLTF, children: [] };
      const uzly = [koren], meshe = [], accessory = [], pohledy = [], kusy = [];
      let delka = 0;
      // každý kus dat začíná na násobku 4 bajtů (mezery jsou nulové)
      const pridej = (pole, cil, popis) => {
        pohledy.push({ buffer: 0, byteOffset: delka, byteLength: pole.byteLength, target: cil });
        kusy.push([delka, pole]);
        delka = zarovnej(delka + pole.byteLength);
        accessory.push(Object.assign({ bufferView: pohledy.length - 1 }, popis));
        return accessory.length - 1;
      };
      for (const o of objekty || []) {
        const primitivy = primitivyObjektu(o, uhel, material);
        if (!primitivy.length) continue;                 // prázdné těleso (nebo jen zdegenerované trojúhelníky)
        const nazev = String(o.nazev || '').trim() || 'objekt';
        meshe.push({
          name: nazev,
          primitives: primitivy.map(p => {
            const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], n = p.poz.length / 3;
            for (let i = 0; i < p.poz.length; i += 3) for (let k = 0; k < 3; k++) { const x = p.poz[i + k]; if (x < min[k]) min[k] = x; if (x > max[k]) max[k] = x; }
            return {
              attributes: {
                POSITION: pridej(p.poz, 34962, { componentType: 5126, count: n, type: 'VEC3', min, max }),
                NORMAL: pridej(p.nor, 34962, { componentType: 5126, count: n, type: 'VEC3' }),
              },
              indices: pridej(p.idx, 34963, { componentType: p.idx instanceof Uint16Array ? 5123 : 5125, count: p.idx.length, type: 'SCALAR' }),
              material: p.mat, mode: 4,
            };
          }),
        });
        koren.children.push(uzly.length);
        uzly.push({ name: nazev, mesh: meshe.length - 1 });
      }
      if (!meshe.length) throw chyba('GLB: není co zapsat (žádné těleso s trojúhelníky)');
      const scena = { nodes: [0] };
      if (volby.nazev) scena.name = String(volby.nazev);
      const gltf = {
        asset: { version: '2.0', generator: 'Modelar 3D' },
        scene: 0, scenes: [scena], nodes: uzly, meshes: meshe, materials: materialy,
        accessors: accessory, bufferViews: pohledy, buffers: [{ byteLength: delka }],
      };
      const text = new TextEncoder().encode(JSON.stringify(gltf));
      const dJson = zarovnej(text.length), celkem = 12 + 8 + dJson + 8 + delka;
      if (celkem > 0xFFFFFFFF) throw chyba('GLB: model je příliš velký (soubor by měl víc než 4 GB)');
      const out = new Uint8Array(celkem), d = new DataView(out.buffer);
      d.setUint32(0, MAGIC, true); d.setUint32(4, 2, true); d.setUint32(8, celkem, true);
      d.setUint32(12, dJson, true); d.setUint32(16, BLOK_JSON, true);
      out.set(text, 20);
      out.fill(0x20, 20 + text.length, 20 + dJson);     // JSON se doplňuje mezerami, binární blok nulami
      const b0 = 20 + dJson;
      d.setUint32(b0, delka, true); d.setUint32(b0 + 4, BLOK_BIN, true);
      for (const [od, pole] of kusy) out.set(doBajtu(pole), b0 + 8 + od);
      return out;
    },

    /** Uint8Array | ArrayBuffer (GLB, případně textový .gltf s vloženými daty) →
        [{nazev, sit (svět, mm, Z nahoru; svařená), barva ('#rrggbb' | null), barvyTroj?, paleta?}] – objekt na každý uzel se sítí.
        volby: tol (tolerance svaření v mm, výchozí 1e-5), maxBajtu, maxTroj (stropy velikosti). */
    cti(bajty, volby = {}) {
      try {
        let u8;
        if (bajty instanceof Uint8Array) u8 = bajty;
        else if (bajty instanceof ArrayBuffer) u8 = new Uint8Array(bajty);
        else if (ArrayBuffer.isView(bajty)) u8 = new Uint8Array(bajty.buffer, bajty.byteOffset, bajty.byteLength);
        else throw chyba('GLB: nejsou to data souboru');
        const maxBajtu = volby.maxBajtu || MAX_BAJTU, maxTroj = volby.maxTroj || MAX_TROJ, tol = volby.tol > 0 ? volby.tol : 1e-5;
        if (u8.length > maxBajtu) throw chyba(`GLB je příliš velký (víc než ${Math.round(maxBajtu / 1e6)} MB)`);
        const { json, bin } = rozeber(u8);
        if (objekt(json.asset) && json.asset.version !== undefined && !/^2(\.|$)/.test(String(json.asset.version)))
          throw chyba(`glTF verze ${zkrat(json.asset.version)} neumím (jen 2.0)`);
        // povinná rozšíření: komprese geometrie neumím; materiály, textury a světla tvar nemění
        for (const r of Array.isArray(json.extensionsRequired) ? json.extensionsRequired : []) {
          if (/draco/i.test(r)) throw chyba('komprimovaný GLB (Draco) neumím – ulož ho bez komprese');
          if (/meshopt/i.test(r)) throw chyba('komprimovaný GLB (meshopt) neumím – ulož ho bez komprese');
          if (!/^(KHR_materials_|KHR_texture_|EXT_texture_|KHR_mesh_quantization$|KHR_lights_punctual$|KHR_xmp)/.test(r))
            throw chyba(`GLB vyžaduje rozšíření ${zkrat(r)}, které neumím`);
        }
        const uzly = Array.isArray(json.nodes) ? json.nodes : [], meshe = Array.isArray(json.meshes) ? json.meshes : [];
        const C = ctecka(json, bin, maxTroj);
        // kořeny: výchozí scéna (jinak první); soubor bez scén = všechny uzly, které nejsou ničí děti
        let koreny;
        const sceny = Array.isArray(json.scenes) ? json.scenes : [];
        const scena = sceny[cele(json.scene) ? json.scene : 0];
        if (objekt(scena)) koreny = Array.isArray(scena.nodes) ? scena.nodes : [];
        else {
          const deti = new Set();
          for (const u of uzly) if (objekt(u) && Array.isArray(u.children)) u.children.forEach(d => deti.add(d));
          koreny = uzly.map((u, i) => i).filter(i => !deti.has(i));
        }
        const vysledek = [], naCeste = new Uint8Array(uzly.length);
        let navstev = 0, trojCelkem = 0;

        const pridej = (u, m) => {
          const s = C.sitMeshe(u.mesh);
          if (!s) return;
          // tisíckrát sdílený uzel (soubor o kilobajtu, miliony instancí) by zabral paměť dřív, než by došly uzly
          if (vysledek.length >= MAX_TELES) throw chyba('GLB má příliš mnoho uzlů');
          // instance téže sítě ve stovkách uzlů: hlídá se celkový počet trojúhelníků
          if ((trojCelkem += s.idx.length / 3) > maxTroj) throw chyba(`GLB má příliš mnoho trojúhelníků (víc než ${+(maxTroj / 1e6).toFixed(3)} milionů)`);
          const p = s.poz, poz = new Float32Array(p.length);
          for (let i = 0; i < p.length; i += 3) {
            const x = p[i], y = p[i + 1], z = p[i + 2];
            poz[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
            poz[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
            poz[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          }
          for (let i = 0; i < poz.length; i++) if (!isFinite(poz[i])) throw chyba('GLB obsahuje neplatné souřadnice (NaN nebo nekonečno)');
          // zrcadlící matice (záporný determinant) obrací stěny naruby – otočit zpět
          const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
          let idx = s.idx;
          if (det < 0) { idx = Uint32Array.from(idx); for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } }
          const zachovane = [];
          const sv = M.svarSit(poz, idx, tol, zachovane);
          if (!sv.idx.length) return;
          // vyhodit vrcholy, které po svaření nic nepoužívá (zbyly po zdegenerovaných trojúhelnících)
          const novy = new Int32Array(sv.poz.length / 3);
          let n = 0, np = sv.poz, ni = sv.idx;
          for (let i = 0; i < ni.length; i++) novy[ni[i]] = 1;
          for (let v = 0; v < novy.length; v++) novy[v] = novy[v] ? n++ : -1;
          if (n < novy.length) {
            np = new Float32Array(n * 3); ni = new Uint32Array(sv.idx.length);
            for (let v = 0; v < novy.length; v++) if (novy[v] >= 0) { const k = novy[v] * 3; np[k] = sv.poz[v * 3]; np[k + 1] = sv.poz[v * 3 + 1]; np[k + 2] = sv.poz[v * 3 + 2]; }
            for (let i = 0; i < ni.length; i++) ni[i] = novy[sv.idx[i]];
          }
          const mesh = meshe[u.mesh];
          const jmeno = [u.name, mesh.name].find(x => typeof x === 'string' && x.trim());
          const out = { nazev: jmeno ? jmeno.trim() : '', sit: { poz: np, idx: ni }, barva: null };
          // barvy po trojúhelnících: paleta, index, převládající barva jako barva objektu (stejně jako OBJ a 3MF)
          // (trojúhelník bez barvy mezi barevnými dostane výchozí šedou)
          if (zachovane.some(t => s.barvy[t] >= 0)) {
            const paleta = [], pocty = [], kde = new Map(), zIndexu = new Map(), cisla = new Int32Array(zachovane.length);
            for (let k = 0; k < cisla.length; k++) {
              const b = s.barvy[zachovane[k]];
              let j = zIndexu.get(b);
              if (j === undefined) {
                const h = b >= 0 ? C.paleta[b] : VYCHOZI_BARVA;
                j = kde.get(h);
                if (j === undefined) { j = paleta.length; paleta.push(h); pocty.push(0); kde.set(h, j); }
                zIndexu.set(b, j);
              }
              cisla[k] = j; pocty[j]++;
            }
            let nej = 0;
            for (let j = 1; j < pocty.length; j++) if (pocty[j] > pocty[nej]) nej = j;
            out.barva = paleta[nej];
            if (paleta.length > 1 && paleta.length < 65536) Object.assign(out, { barvyTroj: Uint16Array.from(cisla), paleta });   // víc barev se do Uint16 nevejde
          }
          vysledek.push(out);
        };

        const projdi = (i, rodic, hloubka) => {
          const u = uzly[i];
          if (!cele(i) || !objekt(u)) throw chyba('GLB je poškozený (odkaz na neexistující uzel)');
          if (naCeste[i]) throw chyba('GLB je poškozený (uzly tvoří cyklus)');
          if (hloubka > MAX_HLOUBKA) throw chyba('GLB má příliš hluboko vnořené uzly');
          if (++navstev > MAX_UZLU) throw chyba('GLB má příliš mnoho uzlů');
          naCeste[i] = 1;
          const mistni = maticeUzlu(u), m = mistni ? nasob(rodic, mistni) : rodic;
          if (u.mesh !== undefined) pridej(u, m);
          if (u.children !== undefined) {
            if (!Array.isArray(u.children)) throw chyba('GLB je poškozený (neplatný seznam dětí uzlu)');
            for (const d of u.children) projdi(d, m, hloubka + 1);
          }
          naCeste[i] = 0;
        };
        for (const k of koreny) projdi(k, Z_GLTF, 0);
        if (!vysledek.length) throw chyba('GLB neobsahuje žádné těleso (žádné trojúhelníky ve scéně)');
        return vysledek;
      } catch (e) {
        if (e && e.glb) throw e;
        // nečekaná stavba souboru nesmí skončit pádem programu
        if (e instanceof RangeError) throw chyba('GLB je příliš velký (na jeho načtení nestačí paměť)');
        throw chyba('GLB je poškozený (má nečekanou stavbu)');
      }
    },
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
