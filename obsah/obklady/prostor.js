/* Kladečský plán – 3D pohled na celou místnost (three.js r128, načítá se až při otevření).
   stavba(pr, RR, M, THREE, misto) → sítě bez DOM (měří je test); vytvor(prvek, {data, vyber}) → plátno s ovládáním.
   Kreslí se jen při změně. Při otáčení se sníží rozlišení, po zastavení se dokreslí ostře – kvůli slabé grafice na 4K.
   Stěny jsou jednostranné: ta, která by překážela ve výhledu zvenku, prostě není vidět. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const O = uzel ? require('./jadro.js') : window.OBKLADY, MI = uzel ? require('./mistnost.js') : window.OBKLADY_MISTNOST;
  const BARVY = { okno: '#a9cfe4', dvere: '#b08a62', vana: '#f3f5f6', krabice: '#fbfbf8', prostup: '#8e999f', odpad: '#8e999f', vpust: '#7d888e', jiny: '#c3cbd0' };
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }, krat = (c, k) => c.map(v => Math.min(1, v * k));

  /** Trojúhelníky všech ploch. Vrací {plochy: [{i, sit, konce: po kolika vrcholech končí která dlaždice v pořadí kladení, faze}], pozadi, doplnky, obrysy, box}. */
  function stavba(pr, RR, M, THREE) {
    const sit = () => ({ p: [], n: [], c: [], g: [] }), V2 = THREE.Vector2;
    const pridej = (S, m, K, h, barva, lesk = 0) => { // K = [vnější, díra…] v souřadnicích plochy
      const n = m.n, vrch = (x, y) => { const q = MI.bod(m, x, y, h); S.p.push(q[0], q[2], -q[1]); S.n.push(n[0], n[2], -n[1]); S.c.push(barva[0], barva[1], barva[2]); S.g.push(lesk); };
      const R = K[0]; if (K.length === 1 && R.length < 5 && (R.length < 4 || vypukly(R))) { for (let i = 1; i + 1 < R.length; i++) for (const q of [R[0], R[i], R[i + 1]]) vrch(q[0], q[1]); return; }
      const A = K.map(Q => Q.map(q => new V2(q[0], q[1]))), T = THREE.ShapeUtils.triangulateShape(A[0], A.slice(1)), B = [].concat(...K);
      for (const t of T) { const a = B[t[0]], b = B[t[1]], c = B[t[2]], o = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); for (const q of o >= 0 ? [a, b, c] : [a, c, b]) vrch(q[0], q[1]); }
    };
    const vypukly = R => { for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], c = R[(i + 2) % R.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) return false; } return true; };
    const ob = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], kladne = R => (O.plochaKruhu(R) > 0 ? R : R.slice().reverse());
    const plochy = [], pozadi = sit(), doplnky = sit(), obrysy = []; let maxZ = 0; pr.plochy.forEach((p, i) => { if (p.typ === 'stena') maxZ = Math.max(maxZ, (p.vyska0 || 0) + MI.vyska(p)); });
    pr.plochy.forEach((p, i) => {
      const m = M.mista[i], R = RR[i], S = sit(), spara = krat(rgb(p.barvaSpary), 0.9), konce = []; let faze = 0;
      pridej(pozadi, m, [kladne(p.body)], 0, spara);
      if (R && !R.chyba) {
        const P = MI.poradi(pr, i, R, M); P.kroky.forEach((k, j) => { for (const x of k) { const d = R.dlazdice[x], z = 1 + (((x * 2654435761) >>> 0) % 7 - 3) * 0.008, b = krat(rgb(d.m.barva), z); for (const q of d.kusy) pridej(S, m, q.O, 2, b, 1); konce.push(S.p.length / 3); } if (j < P.faze) faze = konce.length; });
        const Z = O.zlomy(p, pr.materialy), bx = R.G.box; for (const o of ['x', 'y']) for (const k of Z[o]) if (k.d) for (const K of O.prunikTvaru([kladne(p.body)], [o === 'x' ? ob(k.od, bx[1], k.do - k.od, bx[3] - bx[1]) : ob(bx[0], k.od, bx[2] - bx[0], k.do - k.od)])) pridej(doplnky, m, K, 1, [0.36, 0.38, 0.4]);
      }
      for (const o of p.otvory) {
        const K = O.obrysOtvoru(o); if (p.typ === 'stena' && o.druh === 'vana' && M.paty.some(t => t.stena === i && pr.plochy[t.podlaha].otvory.some(v => v.druh === 'vana'))) continue;
        const uvnitr = O.prunikTvaru([K], [p.body]); for (const T of uvnitr) pridej(doplnky, m, T, 3, rgb(BARVY[o.druh] || BARVY.jiny), o.druh === 'okno' ? 1 : 0.4);
        if (o.druh === 'okno' || o.druh === 'dvere') { const r = Math.min(55, o.w * 0.12, o.h * 0.12), bi = [0.96, 0.96, 0.95]; for (const T of O.prunikTvaru([K], [p.body]).length ? O.rozdilTvaru(O.prunikTvaru([K], [p.body]).flat(), [ob(o.x + r, o.y + (o.druh === 'dvere' ? -1 : r), o.w - 2 * r, o.h - r * (o.druh === 'dvere' ? 1 : 2) + (o.druh === 'dvere' ? 1 : 0))]) : []) pridej(doplnky, m, T, 5, bi); }
        if (o.druh === 'krabice') for (const d of [-9.5, 9.5]) pridej(doplnky, m, [O.kruh(o.x + d, o.y, 2.6, 8)], 5, [0.15, 0.15, 0.15]);
        if (p.typ === 'podlaha' && o.druh === 'vana') { // vana jako kvádr s nádobou
          const vv = M.paty.filter(t => t.podlaha === i).flatMap(t => pr.plochy[t.stena].otvory.filter(q => q.druh === 'vana').map(q => q.h)), h = vv.length ? Math.max(...vv) : 560, bi = [0.93, 0.95, 0.96], r = Math.min(70, o.w * 0.1, o.h * 0.1), A = kladne(K);
          pridej(doplnky, m, [A], h, bi, 0.6); pridej(doplnky, m, [ob(o.x + r, o.y + r, o.w - 2 * r, o.h - 2 * r)], h + 2, [0.8, 0.84, 0.87], 0.8);
          A.forEach((a, j) => { const b = A[(j + 1) % A.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], S0 = MI.bod(m, a[0], a[1]); pridej(doplnky, { x0: 0, y0: 0, S: S0, u: [d[0], d[1], 0], v: [0, 0, 1], n: [d[1], -d[0], 0] }, [ob(0, 0, L, h)], 0, bi, 0.6); });
        }
      }
      obrysy.push({ i, B: p.body.map(q => { const w = MI.bod(m, q[0], q[1], 6); return [w[0], w[2], -w[1]]; }) });
      plochy.push({ i, sit: S, konce, faze });
    });
    // omítka nad obkladem a u hran bez obkladu
    M.skupiny.forEach((g, k) => { if (g.podlaha == null) return; const p = pr.plochy[g.podlaha], H = pr.plochy.some((q, i) => q.typ === 'stena' && M.mista[i].skup === k) ? Math.max(2600, maxZ + 150) : 700; for (const e of MI.hrany(p)) pridej(pozadi, { x0: 0, y0: 0, S: [e.A[0] + g.dx, e.A[1], 0], u: [e.d[0], e.d[1], 0], v: [0, 0, 1], n: [-e.ven[0], -e.ven[1], 0] }, [ob(0, 0, e.L, H)], -4, [0.86, 0.85, 0.82]); });
    // sokl a lišty
    const N = MI.sokly(pr, M); for (const q of N.kusy) { const u = q.u, L = u.do - u.od, d = [(u.B[0] - u.A[0]) / L, (u.B[1] - u.A[1]) / L], g = M.mista[q.i]; pridej(doplnky, { x0: 0, y0: 0, S: [u.A[0] + g.S[0], u.A[1] + g.S[1], 0], u: [d[0], d[1], 0], v: [0, 0, 1], n: [-u.ven[0], -u.ven[1], 0] }, [ob(q.x0, 3, q.w, q.v)], 9, krat(rgb(q.m.barva), 0.97), 1); }
    for (const l of MI.listy(pr, RR, M)) { const m = M.mista[l.i], L = l.delka, n = [-(l.b[1] - l.a[1]) / L * 5, (l.b[0] - l.a[0]) / L * 5]; pridej(doplnky, m, [kladne([[l.a[0] - n[0], l.a[1] - n[1]], [l.b[0] - n[0], l.b[1] - n[1]], [l.b[0] + n[0], l.b[1] + n[1]], [l.a[0] + n[0], l.a[1] + n[1]]])], 6, [0.62, 0.64, 0.66], 1); }
    return { plochy, pozadi, doplnky, obrysy, vyska: maxZ };
  }

  /* ---------- plátno ---------- */
  const VERT = 'attribute float lesk;varying vec3 vC;varying vec3 vN;varying vec3 vP;varying float vL;void main(){vC=color;vN=normal;vL=lesk;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  const FRAG = 'precision highp float;uniform vec3 svetlo;uniform vec3 oko;varying vec3 vC;varying vec3 vN;varying vec3 vP;varying float vL;void main(){vec3 d=svetlo-vP;float r=length(d);vec3 L=d/r;float a=max(dot(vN,L),0.0);float u=1.0/(1.0+r*r/3.2e7);vec3 V=normalize(oko-vP);vec3 H=normalize(L+V);float s=pow(max(dot(vN,H),0.0),70.0)*vL*0.22;vec3 c=vC*(0.62+0.18*vN.y*0.5+0.42*a*u)+s;gl_FragColor=vec4(c,1.0);}';

  function vytvor(misto, volby) {
    const THREE = window.THREE; let W = 1, H = 1, S = null, M = null, pr = null, ram = 0, cas = 0, hrube = false, strop = 1.5e6, minule = 0, rychlych = 0, pomalych = 0;   // rozlišení se mění po skocích, každá změna je nové plátno
    const sitky = [], stav = { snimku: 0, hrubych: 0, trojuhelniku: 0 };
    const platno = document.createElement('canvas'); platno.tabIndex = 0; platno.className = 'platno3d'; platno.setAttribute('role', 'application'); misto.appendChild(platno);
    let r; try { r = new THREE.WebGLRenderer({ canvas: platno, antialias: true, powerPreference: 'default', preserveDrawingBuffer: false }); } catch (e) { platno.remove(); return null; }
    const scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(42, 1, 60, 60000), mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, uniforms: { svetlo: { value: new THREE.Vector3() }, oko: { value: kam.position } } }), cara = new THREE.LineBasicMaterial({ color: 0x3b82f6 });
    const P = { rezim: 'venku', az: -0.6, el: 0.62, r: 6000, cil: new THREE.Vector3(), smer: Math.PI / 2, sklon: -0.08, oko: new THREE.Vector3() }; let obrys = null, box = [0, 0, 1000, 1000], postup = null;
    function velikost() { const b = misto.getBoundingClientRect(); W = Math.max(1, Math.round(b.width)); H = Math.max(1, Math.round(b.height)); kam.aspect = W / H; r.setSize(W, H, false); platno.style.width = W + 'px'; platno.style.height = H + 'px'; rozliseni(); }
    let pomer = 0; function rozliseni() { const dpr = window.devicePixelRatio || 1, k = Math.min(dpr, Math.sqrt((hrube ? strop : 6e6) / (W * H))); if (Math.abs(k - pomer) > 0.01) { pomer = k; r.setPixelRatio(k); } }
    /** Jeden snímek; pohyb = true kreslí hruběji a za chvíli se dokreslí ostře. */
    function kresli(pohyb) { if (pohyb) { hrube = true; clearTimeout(cas); cas = setTimeout(() => { hrube = false; minule = 0; naplanuj(); }, 170); } naplanuj(); }
    function naplanuj() { if (!ram) ram = requestAnimationFrame(snimek); }
    function snimek(t) {
      ram = 0; if (!S || misto.hidden) return; if (hrube && minule) { const d = t - minule; if (d > 45 && d < 400) { rychlych = 0; if (++pomalych > 2) { pomalych = 0; strop = Math.max(4e5, strop * 0.7); } } else { pomalych = 0; if (d < 20 && ++rychlych > 90) { rychlych = 0; strop = Math.min(2.5e6, strop * 1.25); } } } minule = hrube ? t : 0;
      rozliseni(); kamera(); r.render(scena, kam); stav.snimku++; if (hrube) stav.hrubych++; stav.trojuhelniku = r.info.render.triangles; if (volby.poSnimku) volby.poSnimku(promitni, celem);
      if (hraje) krokHrani(t);
    }
    function kamera() {
      if (P.rezim === 'uvnitr') { kam.fov = W < H ? 88 : 72; kam.position.copy(P.oko); const c = Math.cos(P.sklon); kam.up.set(0, 1, 0); kam.lookAt(P.oko.x + Math.cos(P.smer) * c, P.oko.y + Math.sin(P.sklon), P.oko.z - Math.sin(P.smer) * c); } else { kam.fov = 42; const c = Math.cos(P.el); kam.position.set(P.cil.x + P.r * c * Math.sin(P.az), P.cil.y + P.r * Math.sin(P.el), P.cil.z + P.r * c * Math.cos(P.az)); kam.up.set(0, 1, 0); if (P.el > 1.55) kam.up.set(-Math.sin(P.az), 0, -Math.cos(P.az)); kam.lookAt(P.cil); }
      kam.updateProjectionMatrix(); kam.updateMatrixWorld();
    }
    const v3 = new THREE.Vector3(); function promitni(q) { v3.set(q[0], q[2], -q[1]).project(kam); return v3.z > 1 || v3.z < -1 ? null : [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H]; }
    const geom = s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(s.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.c), 3)); g.setAttribute('lesk', new THREE.BufferAttribute(new Float32Array(s.g), 1)); return g; };
    const uklid = () => { for (const x of sitky) { scena.remove(x); x.geometry.dispose(); } sitky.length = 0; };
    /** Nová data: projekt, rozložení, místnost. */
    function nastav(d) {
      const prvni = !S, stary = pr && pr.id; pr = d.pr; M = d.M; uklid(); S = stavba(pr, d.RR, M, THREE);
      for (const s of [S.pozadi, S.doplnky, ...S.plochy.map(q => q.sit)]) { const x = new THREE.Mesh(geom(s), mat); x.frustumCulled = false; x.userData.plocha = S.plochy.find(q => q.sit === s) || null; scena.add(x); sitky.push(x); }
      S.pozadi = S.doplnky = null; for (const q of S.plochy) q.sit = null;   // paměť: dál stačí data na grafice
      if (postup != null) pouzijPostup(); vyznac(pr.aktivni); if (prvni || stary !== pr.id) pohled(P.rezim === 'uvnitr' ? 'uvnitr' : 'venku'); else kresli();
    }
    function vyznac(i) { if (obrys) { scena.remove(obrys); obrys.geometry.dispose(); } const B = S.obrysy.find(q => q.i === i).B; obrys = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(B.map(q => new THREE.Vector3(...q))), cara); scena.add(obrys); }
    /** Předvolené pohledy: venku (z rohu shora), shora, uvnitr. */
    function pohled(co) {
      const g = M.skupiny[M.mista[pr.aktivni].skup], b = g.box, dx = g.dx, w = b[2] - b[0], h = b[3] - b[1], v = Math.max(600, S.vyska); box = [b[0] + dx, b[1], b[2] + dx, b[3]]; P.cil.set((box[0] + box[2]) / 2, v * 0.4, -(box[1] + box[3]) / 2); mat.uniforms.svetlo.value.set(P.cil.x + w * 0.12, Math.max(2300, v * 1.05), P.cil.z + h * 0.1);
      if (co === 'uvnitr') { P.rezim = 'uvnitr'; const stred = g.podlaha == null ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2 - (h < 100 ? 2500 : 0)] : stredMistnosti(pr.plochy[g.podlaha].body), n = M.mista[pr.aktivni]; P.oko.set(stred[0] + dx, Math.min(1550, v * 0.75), -stred[1]); P.smer = n.n[2] ? Math.PI / 2 : Math.atan2(-n.n[1], -n.n[0]); P.sklon = n.n[2] ? -0.6 : -0.12; } else { P.rezim = 'venku'; P.cil.y = v * 0.47; if (co === 'shora') { P.el = Math.PI / 2; P.az = 0; } else { P.el = 0.62; P.az = g.podlaha == null && h < 100 ? 0.35 : nejlepsiStrana(); } vejdi(v); }
      kresli();
    }
    /** Z kterého rohu je vidět nejvíc obkladu. */
    function nejlepsiStrana() { let nej = -0.6, max = -1; for (const az of [-0.6, 0.6, Math.PI - 0.6, 0.6 - Math.PI]) { let s = 0; pr.plochy.forEach((p, i) => { const m = M.mista[i]; if (p.typ === 'stena' && m.skup === M.mista[pr.aktivni].skup) s += Math.max(0, m.n[0] * Math.sin(az) - m.n[1] * Math.cos(az)) * MI.sirka(p) * MI.vyska(p); }); if (s > max * 1.001) { max = s; nej = az; } } return nej; }
    /** Je plocha natočená ke kameře (jinak je vidět jen její místo)? */
    function celem(i) { const q = M.mista[i], n = q.n; return n[0] * (kam.position.x - q.S[0]) + n[1] * (-kam.position.z - q.S[1]) + n[2] * (kam.position.y - q.S[2]) > 0; }
    /** Vzdálenost, ze které je vidět celá místnost i s okraji pro tlačítka: nejmenší, kdy všech 8 rohů padne do okna. */
    function vejdi(v) {
      const R = []; for (const x of [box[0], box[2]]) for (const y of [box[1], box[3]]) for (const z of [0, v]) R.push([x, y, z]); const nahore = Math.min(50, H * 0.15), dole = H - Math.min(64, H * 0.2), kraj = Math.min(24, W * 0.05);
      const ok = d => { P.r = d; kamera(); return R.every(q => { const s = promitni(q); return s && s[0] >= kraj && s[0] <= W - kraj && s[1] >= nahore && s[1] <= dole; }); };
      let a = 300, b = 45000; for (let i = 0; i < 22; i++) { const s = (a + b) / 2; if (ok(s)) b = s; else a = s; } P.r = b;
    }
    const stredMistnosti = B => { const b = O.box(B); let n = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], nd = -1; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const q = [b[0] + (b[2] - b[0]) * i / 12, b[1] + (b[3] - b[1]) * j / 12]; if (!O.uvnitr(q, B)) continue; let d = Infinity; B.forEach((a, k) => { const c = B[(k + 1) % B.length], x = c[0] - a[0], y = c[1] - a[1], t = O.cl(((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); d = Math.min(d, Math.hypot(q[0] - a[0] - t * x, q[1] - a[1] - t * y)); }); if (d > nd) { nd = d; n = q; } } return n; };

    /* postup kladení: nejdřív stěny od linky, pak podlahy, nakonec spodní řady */
    const poradiPloch = () => { const st = S.plochy.filter(q => pr.plochy[q.i].typ === 'stena'), po = S.plochy.filter(q => pr.plochy[q.i].typ === 'podlaha'); return [...st.map(q => [q, 0, q.faze]), ...po.map(q => [q, 0, q.konce.length]), ...st.map(q => [q, q.faze, q.konce.length])].filter(u => u[2] > u[1]); };
    const celkem = () => (S ? S.plochy.reduce((s, q) => s + q.konce.length, 0) : 0);
    function pouzijPostup() { const hot = new Map(S.plochy.map(q => [q, 0])); let n = postup == null ? Infinity : postup; for (const [q, a, b] of poradiPloch()) { const k = Math.min(n, b - a); if (k <= 0) break; hot.set(q, a + k); n -= k; } for (const x of sitky) { const q = x.userData.plocha; if (q) x.geometry.setDrawRange(0, postup == null ? Infinity : hot.get(q) ? q.konce[hot.get(q) - 1] : 0); } }
    function nastavPostup(n) { postup = n == null || n >= celkem() ? null : Math.max(0, n); pouzijPostup(); kresli(true); }
    let hraje = false, od = 0; function krokHrani(t) { if (!od) od = t - (postup || 0) / celkem() * 12000; const n = Math.round((t - od) / 12000 * celkem()); if (n >= celkem()) { hraj(false); nastavPostup(null); } else { postup = n; pouzijPostup(); kresli(true); } if (volby.naPostup) volby.naPostup(postup == null ? celkem() : postup, celkem(), hraje); }
    function hraj(z) { hraje = z; od = 0; if (z) { if (postup == null) postup = 0; kresli(true); } if (volby.naPostup) volby.naPostup(postup == null ? celkem() : postup, celkem(), hraje); }

    /* ovládání */
    const prsty = new Map(); let tah = null;
    const bodV = e => { const b = platno.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const omez = () => { P.el = O.cl(P.el, -0.2, Math.PI / 2); P.r = O.cl(P.r, 300, 45000); P.sklon = O.cl(P.sklon, -1.45, 1.3); };
    function posun(dx, dy) { if (P.rezim === 'uvnitr') return; const k = P.r * Math.tan(21 * Math.PI / 180) * 2 / H, e = kam.matrixWorld.elements; P.cil.x += (-dx * e[0] + dy * e[4]) * k; P.cil.y += (-dx * e[1] + dy * e[5]) * k; P.cil.z += (-dx * e[2] + dy * e[6]) * k; }
    function priblizit(f) { if (P.rezim === 'uvnitr') { const k = f > 1 ? 160 : -160, x = P.oko.x + Math.cos(P.smer) * k, z = P.oko.z - Math.sin(P.smer) * k; P.oko.x = O.cl(x, box[0] + 150, box[2] - 150); P.oko.z = O.cl(z, -box[3] + 150, -box[1] + (box[3] - box[1] < 200 ? 4500 : -150)); } else P.r /= f; omez(); kresli(true); }
    platno.addEventListener('pointerdown', e => { prsty.set(e.pointerId, bodV(e)); try { platno.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } platno.focus({ preventScroll: true }); if (volby.naDotek) volby.naDotek(); tah = { m: bodV(e), klik: prsty.size === 1 && e.button === 0, posun: e.button === 2 || e.button === 1 || e.shiftKey }; if (hraje) hraj(false); e.preventDefault(); });
    platno.addEventListener('pointermove', e => {
      if (!prsty.has(e.pointerId) || !tah) return; const m = bodV(e), z = prsty.get(e.pointerId);
      if (prsty.size === 2) { const [a, b] = [...prsty.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]), s0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; prsty.set(e.pointerId, m); const [c, d] = [...prsty.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]), s1 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2]; tah.klik = false; posun(s1[0] - s0[0], s1[1] - s0[1]); if (d0 > 10 && P.rezim !== 'uvnitr') P.r *= d0 / d1; else if (Math.abs(d1 - d0) > 3) priblizit(d1 > d0 ? 1.05 : 0.95); omez(); kresli(true); return; }
      const dx = m[0] - z[0], dy = m[1] - z[1]; if (tah.klik && Math.hypot(m[0] - tah.m[0], m[1] - tah.m[1]) < 4) return; tah.klik = false; prsty.set(e.pointerId, m);
      if (tah.posun) posun(dx, dy); else if (P.rezim === 'uvnitr') { P.smer += dx * 0.0045; P.sklon += dy * 0.0045; } else { P.az -= dx * 0.0075; P.el += dy * 0.0075; } omez(); kresli(true);
    });
    const konec = e => { const byl = prsty.delete(e.pointerId); if (byl && tah && tah.klik && e.type === 'pointerup') { const i = plochaV(tah.m); if (i != null) volby.vyber(i); } if (!prsty.size) tah = null; };
    platno.addEventListener('pointerup', konec); platno.addEventListener('pointercancel', konec); platno.addEventListener('contextmenu', e => e.preventDefault());
    platno.addEventListener('wheel', e => { e.preventDefault(); priblizit(P.rezim === 'uvnitr' ? (e.deltaY < 0 ? 2 : 0.5) : Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0012))); }, { passive: false });
    platno.addEventListener('keydown', e => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (s) { if (P.rezim === 'uvnitr') { P.smer -= s[0] * 0.09; P.sklon += s[1] * 0.07; } else { P.az += s[0] * 0.09; P.el += s[1] * 0.07; } omez(); } else if (e.key === '+' || e.key === '-') priblizit(e.key === '+' ? 1.15 : 1 / 1.15); else return; e.preventDefault(); e.stopPropagation(); kresli(true); });
    platno.addEventListener('webglcontextlost', e => { e.preventDefault(); if (volby.ztrata) volby.ztrata(); });
    /** Která plocha je pod kurzorem: paprsek proti rovinám ploch, jen zepředu. */
    function plochaV(m) {
      kamera(); v3.set(m[0] / W * 2 - 1, 1 - m[1] / H * 2, 0.5).unproject(kam); const o = [kam.position.x, -kam.position.z, kam.position.y], c = [v3.x, -v3.z, v3.y], d = [c[0] - o[0], c[1] - o[1], c[2] - o[2]]; let nej = null, nt = Infinity;
      pr.plochy.forEach((p, i) => { const q = M.mista[i], n = q.n, j = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (j > -1e-9) return; const t = ((q.S[0] - o[0]) * n[0] + (q.S[1] - o[1]) * n[1] + (q.S[2] - o[2]) * n[2]) / j; if (t <= 0 || t >= nt) return; const w = [o[0] + d[0] * t - q.S[0], o[1] + d[1] * t - q.S[1], o[2] + d[2] * t - q.S[2]], x = w[0] * q.u[0] + w[1] * q.u[1] + w[2] * q.u[2] + q.x0, y = w[0] * q.v[0] + w[1] * q.v[1] + w[2] * q.v[2] + q.y0; if (O.uvnitr([x, y], p.body)) { nt = t; nej = i; } }); return nej;
    }
    /** Obrázek PNG: šířka v bodech. */
    function obrazek(sirka = 2400) { const w = W, h = H, k = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(sirka, Math.round(sirka * h / w), false); scena.background = new THREE.Color(0xffffff); if (obrys) obrys.visible = false; kamera(); r.render(scena, kam); const u = platno.toDataURL('image/png'); scena.background = null; if (obrys) obrys.visible = true; r.setPixelRatio(k); r.setSize(w, h, false); pomer = 0; hrube = false; kresli(); return u; }
    function tema(barva, akcent) { r.setClearColor(new THREE.Color(barva), 1); cara.color.set(akcent); kresli(); }
    function zrus() { hraje = false; if (ram) cancelAnimationFrame(ram); clearTimeout(cas); uklid(); if (obrys) obrys.geometry.dispose(); mat.dispose(); cara.dispose(); r.dispose(); r.forceContextLoss(); platno.remove(); }
    velikost(); return { nastav, vyznac: i => { vyznac(i); kresli(); }, pohled, velikost: () => { velikost(); kresli(); }, kresli, postup: nastavPostup, hraj, celkem, priblizit, obrazek, tema, zrus, plochaV, promitni, stav, P, platno, get hraje() { return hraje; } };
  }
  const API = { stavba, vytvor };
  if (uzel) module.exports = API; else window.OBKLADY_3D = API;
})();
