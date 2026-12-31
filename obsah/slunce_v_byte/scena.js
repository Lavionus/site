/* Slunce v bytě – 3D: pokoj s paprsky, pohled z okna a dům zvenku. Potřebuje THREE (r160) a SVIT.
   Osy jako ve výpočtu (z nahoru, metry); stíny dělá jedno směrové světlo ze skutečné polohy slunce. */
(function () {
  'use strict';
  const T3 = window.THREE, S = window.SVIT, V = (x, y, z) => new T3.Vector3(x, y, z), RAD = Math.PI / 180;
  const mez = (x, a, b) => Math.min(b, Math.max(a, x)), hladce = (a, b, x) => { const t = mez((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------- povrchy
  const nahoda = s => () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  function platno(w, h, kresli) { const c = document.createElement('canvas'); c.width = w; c.height = h; kresli(c.getContext('2d'), nahoda(w * 7 + h)); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 4; return t; }
  const parkety = () => platno(512, 512, (g, n) => { for (let r = 0; r < 8; r++) for (let x = -(r % 2) * 128; x < 512; x += 256) { const s = 56 + n() * 9; g.fillStyle = `hsl(${28 + n() * 5} ${34 + n() * 8}% ${s}%)`; g.fillRect(x, r * 64, 256, 64); for (let i = 0; i < 26; i++) { g.strokeStyle = `hsla(26 45% ${s - 16}% / ${.05 + n() * .11})`; const y = r * 64 + n() * 64; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 80, y + n() * 6 - 3, x + 170, y + n() * 6 - 3, x + 256, y); g.stroke(); } g.strokeStyle = 'rgba(70,42,20,.32)'; g.lineWidth = 1.4; g.strokeRect(x + .7, r * 64 + .7, 256, 64); g.lineWidth = 1; } });
  const latka = () => platno(128, 128, (g, n) => { for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { const s = 226 + n() * 29 | 0; g.fillStyle = `rgb(${s},${s},${s})`; g.fillRect(x, y, 2, 2); } });
  const drevo = () => platno(256, 256, (g, n) => { g.fillStyle = '#cda373'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 150; i++) { g.strokeStyle = `hsla(${24 + n() * 8} 45% ${34 + n() * 26}% / .18)`; const y = n() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + n() * 14 - 7, 170, y + n() * 14 - 7, 256, y); g.stroke(); } });

  /* pole 3 × 3 m s jedním oknem: dá domům měřítko */
  const fasada = () => platno(128, 128, (g, n) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,80,70,${n() * .05})`; g.fillRect(n() * 128, n() * 128, 1 + n() * 5, 1 + n() * 3); } g.fillStyle = 'rgba(60,55,50,.13)'; g.fillRect(0, 0, 128, 2.5); g.fillStyle = '#f7f5f0'; g.fillRect(38, 30, 52, 66); const q = g.createLinearGradient(0, 34, 0, 92); q.addColorStop(0, '#5a7084'); q.addColorStop(1, '#34424f'); g.fillStyle = q; g.fillRect(42, 34, 21, 58); g.fillRect(65, 34, 21, 58); g.fillStyle = 'rgba(70,64,58,.45)'; g.fillRect(36, 96, 56, 3); });

  // ---------------------------------------------------------------- věci
  function vec(t, tex) {
    const g = new T3.Group(), mat = (c, o) => new T3.MeshStandardMaterial(Object.assign({ color: c, roughness: .85 }, o)), D = mat(0xffffff, { map: tex.drevo, roughness: .6 }), kov = mat(0x3c4147, { roughness: .45, metalness: .5 }), ek = mat(0x11151b, { roughness: .16, metalness: .3 });
    const kv = (x, y, z, a, b, c, m) => { const o = new T3.Mesh(new T3.BoxGeometry(a, b, c), m); o.position.set(x, y, z + c / 2); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, { s, h } = S.VECI[t];
    if (t === 'postel') { const l = mat(0xf2efe8, { map: tex.latka }), p = mat(0x7d9bb0, { map: tex.latka }); kv(0, 0, .08, s, h, .2, D); kv(0, h / 2 - .03, .1, s, .06, .85, D); kv(0, -.02, .28, s - .06, h - .1, .2, l); kv(0, -.32, .46, s - .02, h - .75, .07, p); for (const x of s > 1.2 ? [-s / 4, s / 4] : [0]) kv(x, h / 2 - .3, .48, .62, .4, .11, l); for (const x of [-1, 1]) for (const y of [-1, 1]) kv(x * (s / 2 - .08), y * (h / 2 - .08), 0, .07, .07, .1, D); }
    else if (t === 'stul') { kv(0, 0, .71, s, h, .035, D); for (const x of [-1, 1]) { kv(x * (s / 2 - .06), 0, 0, .05, h - .12, .71, kov); } kv(0, .1, .745, .2, .16, .015, kov); kv(0, .13, .75, .04, .03, .2, kov); kv(0, .1, .86, .62, .035, .37, kov); kv(0, .08, .875, .59, .01, .34, ek); kv(0, -.2, .746, .42, .14, .02, mat(0xd9dde0)); const zid = mat(0x5a6b78, { map: tex.latka }); kv(0, -.78, .42, .46, .44, .07, zid); kv(0, -.98, .55, .44, .06, .42, zid); kv(0, -.78, .04, .06, .06, .4, kov); kv(0, -.78, .02, .5, .07, .04, kov); kv(0, -.78, .02, .07, .5, .04, kov); }
    else if (t === 'televize') { kv(0, .02, 0, s, h - .04, .46, D); kv(0, 0, .46, .5, .2, .03, kov); kv(0, .02, .52, s - .12, .05, .76, kov); kv(0, -.008, .535, s - .15, .01, .73, ek); }
    else if (t === 'pohovka') { const c = mat(0x5d8f86, { map: tex.latka }), c2 = mat(0x74a59b, { map: tex.latka }); kv(0, 0, .12, s, h, .24, c); kv(0, h / 2 - .12, .3, s, .24, .52, c); for (const x of [-1, 1]) kv(x * (s / 2 - .1), 0, .12, .2, h, .48, c); for (const x of [-1, 1]) { kv(x * (s / 4 - .055), -.1, .36, s / 2 - .13, h - .28, .1, c2); kv(x * (s / 4 - .055), h / 2 - .29, .44, s / 2 - .15, .14, .36, c2).rotation.x = -.12; } for (const x of [-1, 1]) for (const y of [-1, 1]) kv(x * (s / 2 - .12), y * (h / 2 - .1), 0, .05, .05, .12, D); }
    else if (t === 'jidelni') { kv(0, 0, .72, s, h, .04, D); for (const x of [-1, 1]) for (const y of [-1, 1]) kv(x * (s / 2 - .07), y * (h / 2 - .07), 0, .06, .06, .72, D); for (const [x, y] of [[-.32, -1], [.32, -1], [-.32, 1], [.32, 1]]) { const Y = y * (h / 2 + .12); kv(x, Y, .43, .42, .42, .035, D); kv(x, Y + y * .19, .45, .4, .03, .42, D); for (const a of [-1, 1]) for (const b of [-1, 1]) kv(x + a * .18, Y + b * .18, 0, .035, .035, .43, D); } }
    else if (t === 'kytka') { const k = new T3.Mesh(new T3.CylinderGeometry(.16, .12, .28, 20), mat(0xb9653f)); k.rotation.x = Math.PI / 2; k.position.z = .14; k.castShadow = true; g.add(k); const n = nahoda(5), l = mat(0x4f8f4a, { side: T3.DoubleSide, roughness: .6 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .1 + n() * .17, z = .36 + n() * .5, e = new T3.Mesh(new T3.SphereGeometry(1, 10, 8), l); e.scale.set(.13, .055, .012); e.position.set(Math.cos(a) * r, Math.sin(a) * r, z); e.rotation.set(0, -.5 - n() * .5, a, 'ZYX'); e.castShadow = true; g.add(e); const st = new T3.Mesh(new T3.CylinderGeometry(.006, .008, z - .2, 5), l); st.rotation.x = Math.PI / 2; st.position.set(Math.cos(a) * r * .5, Math.sin(a) * r * .5, (z + .22) / 2); g.add(st); } }
    else { kv(0, 0, 1.2, s, .04, .68, D); const m = platno(256, 192, (c, n) => { const q = c.createLinearGradient(0, 0, 0, 192); q.addColorStop(0, '#e9b872'); q.addColorStop(.5, '#d98c6a'); q.addColorStop(1, '#3d5a6c'); c.fillStyle = q; c.fillRect(0, 0, 256, 192); for (let i = 0; i < 4; i++) { c.fillStyle = `hsl(${205 - i * 14} 30% ${46 - i * 9}%)`; c.beginPath(); c.moveTo(0, 192); for (let x = 0; x <= 256; x += 8) c.lineTo(x, 104 + i * 20 - Math.sin(x / (30 + i * 9) + i * 2) * 11 - n() * 3); c.lineTo(256, 192); c.fill(); } }); kv(0, -.023, 1.24, s - .08, .008, .6, mat(0xffffff, { map: m })); }
    return g;
  }

  // ---------------------------------------------------------------- stavba pokoje
  const zahod = o => o.traverse(q => { if (q.geometry) q.geometry.dispose(); if (q.material) for (const m of [].concat(q.material)) { if (m.map && m.map.nase) m.map.dispose(); m.dispose(); } });
  function pokoj(d, tex) {
    const g = new T3.Group(), steny = [], m = d.mistnost, t = Math.max(.05, m.zed), stin = new T3.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, shadowSide: T3.FrontSide });
    const kv = (a, b, c, e, f, h, mat, cil = g) => { if (b - a < .001 || e - c < .001 || h - f < .001) return null; const o = new T3.Mesh(new T3.BoxGeometry(b - a, e - c, h - f), mat); o.position.set((a + b) / 2, (c + e) / 2, (f + h) / 2); o.castShadow = o.receiveShadow = true; cil.add(o); return o; };
    const pt = tex.parkety.clone(); pt.nase = true; pt.needsUpdate = true; pt.repeat.set(m.s / 1.9, m.h / 1.9); const pod = kv(0, m.s, 0, m.h, -.12, 0, new T3.MeshStandardMaterial({ map: pt, roughness: .62 })); pod.castShadow = false; pod.name = 'podlaha';
    kv(-t, m.s + t, -t, m.h + t, m.v, m.v + .15, stin).receiveShadow = false;   // strop jen stíní
    for (let st = 0; st < 4; st++) {
      const w = S.STENY[st], L = S.delkaSteny(m, st), ok = d.okna.filter(o => o.st === st), mat = new T3.MeshStandardMaterial({ color: st === 2 ? 0xe4ddd0 : 0xefe9df, roughness: .95, transparent: true, opacity: 1, shadowSide: T3.FrontSide }), k = st % 2 ? 0 : t;
      const xs = [...new Set([-k, L + k, ...ok.flatMap(o => [o.x - o.s / 2, o.x + o.s / 2])])].sort((a, b) => a - b), zs = [...new Set([-.12, m.v, ...ok.flatMap(o => [o.p, o.p + o.v])])].sort((a, b) => a - b), gs = new T3.Group();
      const dil = (a, b, f, h) => st === 0 ? kv(a, b, -t, 0, f, h, mat, gs) : st === 1 ? kv(m.s, m.s + t, a, b, f, h, mat, gs) : st === 2 ? kv(a, b, m.h, m.h + t, f, h, mat, gs) : kv(-t, 0, a, b, f, h, mat, gs);
      for (let j = 0; j < zs.length - 1; j++) { let od = null; for (let i = 0; i < xs.length - 1; i++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2, dira = ok.some(o => Math.abs(x - o.x) < o.s / 2 && z > o.p && z < o.p + o.v); if (!dira && od === null) od = xs[i]; if (od !== null && (dira || i === xs.length - 2)) { dil(od, dira ? xs[i] : xs[i + 1], zs[j], zs[j + 1]); od = null; } } }
      g.add(gs); steny.push({ mat, n: V(w.n[0], w.n[1], 0), stred: V(...S.naStenu(m, st, L / 2, 0), m.v / 2), op: 1 });
      // rámy, sklo, parapet, markýza
      const ram = new T3.MeshStandardMaterial({ color: 0xf7f7f5, roughness: .5 }), sklo = new T3.MeshBasicMaterial({ color: 0xbfe0f5, transparent: true, opacity: .13, depthWrite: false });
      const naS = (a0, a1, v0, v1, z0, z1, mt) => { const p = S.naStenu(m, st, a0, v0), q = S.naStenu(m, st, a1, v1); return kv(Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1]), z0, z1, mt); };
      for (const o of ok) {
        const a = o.x - o.s / 2, b = o.x + o.s / 2, z0 = o.p, z1 = o.p + o.v, v0 = t * .55, v1 = v0 + .06, r = .045, kr = o.s > 1.1 ? 2 : 1, bez = q => { if (q) q.castShadow = false; };
        for (const q of [[a, b, z0, z0 + r], [a, b, z1 - r, z1], [a, a + r, z0, z1], [b - r, b, z0, z1], ...(kr > 1 ? [[o.x - r / 2, o.x + r / 2, z0, z1]] : [])]) bez(naS(q[0], q[1], v0, v1, q[2], q[3], ram));   // rámy výpočet nezná, proto ani nestíní
        const sk = naS(a, b, v0 + .025, v0 + .03, z0, z1, sklo); if (sk) sk.castShadow = sk.receiveShadow = false; if (z0 > .25) bez(naS(a - .04, b + .04, -.16, v0, z0 - .035, z0 - .002, ram));
        if (o.pres > 0) { const H = z1 + o.nad, bm = new T3.MeshStandardMaterial({ color: 0xb9b2a6, roughness: .9 }); naS(a - .3, b + .3, m.zed, m.zed + o.pres, H, H + .06, bm); if (o.boky) for (const x of [a - .3, b + .3]) naS(x - .02, x + .02, m.zed, m.zed + o.pres, Math.min(0, z0), H, bm); }
      }
    }
    return { g, steny };
  }
  /* domy a stromy kolem; ve výřezu pokoje jen vrhají stín */
  function okoli(P, tex) {
    const fas = h => { const t = tex.fasada.clone(), r = Math.max(1, Math.round(h / 3.05)) / h; t.nase = true; t.needsUpdate = true; t.repeat.set(1 / 3, -r); t.offset.set(0, r); return t; };   // celá patra; u vytažených stěn běží v = 1 − z
    const g = new T3.Group(), m = P.d.mistnost, domy = [], stin = new T3.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, shadowSide: T3.FrontSide });
    P.tel.forEach((t, i) => {
      if (t.druh === 'strom') { const r = P.d.prekazky[t.i], k = new T3.Mesh(new T3.IcosahedronGeometry(1, 2), new T3.MeshStandardMaterial({ color: 0x5f8f4e, roughness: .95, flatShading: true })), c = t.rohy[0].reduce((a, b) => [a[0] + b[0] / 12, a[1] + b[1] / 12], [0, 0]), h = Math.max(1, r.v - Math.min(2, r.v * .25)); k.scale.set(r.sir / 2, r.sir / 2, h / 2); k.position.set(c[0], c[1], t.v - h / 2); k.castShadow = true; g.add(k); const km = new T3.Mesh(new T3.CylinderGeometry(.18, .24, r.v / 2, 8), new T3.MeshStandardMaterial({ color: 0x6d5038 })); km.rotation.x = Math.PI / 2; km.position.set(c[0], c[1], -m.patro + r.v / 4); g.add(km); domy.push({ o: k, i, plny: k.material, hr: km, strom: r }); return; }
      const h = t.v + m.patro; if (h < .1) return; const [ven, ...diry] = t.rohy, sh = new T3.Shape(ven.map(b => new T3.Vector2(b[0], b[1]))); for (const q of diry) sh.holes.push(new T3.Path(q.map(b => new T3.Vector2(b[0], b[1]))));
      const barva = t.vlastni ? 0xe8c58c : [0xd9d2c5, 0xcfd3d4, 0xdccfb8, 0xd3c4bb][i % 4], mat = [new T3.MeshStandardMaterial({ color: t.vlastni ? 0xc98d5a : 0x9d8f86, roughness: .95 }), new T3.MeshStandardMaterial({ color: barva, roughness: .95, map: h > 2.6 ? fas(h) : null })]; for (const q of mat) q.shadowSide = T3.FrontSide; const o = new T3.Mesh(new T3.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }), mat); o.position.z = -m.patro; o.castShadow = o.receiveShadow = true; g.add(o);
      const hr = new T3.LineSegments(new T3.EdgesGeometry(o.geometry, 25), new T3.LineBasicMaterial({ color: 0x5c6168, transparent: true, opacity: .5 })); hr.position.copy(o.position); g.add(hr); domy.push({ o, i, plny: mat, hr, vlastni: t.vlastni });
    });
    // náš dům: bez mapy jen náznak kolem pokoje; do výpočtu nevstupuje
    const nas = new T3.Group(); if (!P.tel.some(t => t.vlastni)) { const v = Math.max(3.2, m.patro + m.v + 3.2), x0 = -5 - m.s / 2, x1 = m.s * 1.5 + 5, hl = Math.max(10, m.h + 2 * m.zed), sh = new T3.Shape([[x0, -m.zed], [x1, -m.zed], [x1, hl], [x0, hl]].map(q => new T3.Vector2(...q))), o = new T3.Mesh(new T3.ExtrudeGeometry(sh, { depth: v, bevelEnabled: false }), [new T3.MeshStandardMaterial({ color: 0xc98d5a, roughness: .95 }), new T3.MeshStandardMaterial({ color: 0xe8c58c, roughness: .95, map: fas(v) })]); o.position.z = -m.patro; o.castShadow = o.receiveShadow = true; nas.add(o); }
    for (const o of P.d.okna.filter(o => o.st === 0)) { const q = new T3.Mesh(new T3.PlaneGeometry(o.s + .5, o.v + .5), new T3.MeshBasicMaterial({ color: 0xff7a1a, side: T3.DoubleSide })); q.rotation.x = Math.PI / 2; q.position.set(o.x, -m.zed - .08, o.p + o.v / 2); nas.add(q); const r = new T3.Mesh(new T3.PlaneGeometry(o.s, o.v), new T3.MeshBasicMaterial({ color: 0xfff0b8, side: T3.DoubleSide })); r.rotation.x = Math.PI / 2; r.position.set(o.x, -m.zed - .12, o.p + o.v / 2); nas.add(r); } g.add(nas);
    const zem = new T3.Mesh(new T3.CircleGeometry(700, 64), new T3.MeshStandardMaterial({ color: 0x8d9a7c, roughness: 1 })); zem.position.z = -m.patro - .02; zem.receiveShadow = true; g.add(zem);
    return { g, domy, zem, stin, nas };
  }

  // ---------------------------------------------------------------- obloha a dráhy
  function obloha() {
    const m = new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, depthTest: false, uniforms: { s: { value: V(0, 0, 1) }, v: { value: 30 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform vec3 s;uniform float v;
      void main(){vec3 d=normalize(p);float h=max(d.z,0.),c=max(dot(d,s),0.),den=smoothstep(-9.,12.,v),zl=smoothstep(-8.,1.,v)*(1.-smoothstep(4.,22.,v));
      vec3 nahore=mix(vec3(.02,.035,.085),vec3(.2,.42,.74),den),dole=mix(vec3(.05,.07,.13),vec3(.72,.83,.92),den);vec3 b=mix(dole,nahore,pow(h,.55));
      b=mix(b,vec3(.98,.6,.34),zl*pow(1.-h,5.)*(.3+.7*pow(c,2.)));b+=vec3(1.,.82,.55)*(pow(c,350.)*.6+pow(c,14.)*.16)*smoothstep(-4.,3.,v);if(d.z<0.)b=mix(b,vec3(.45,.5,.42)*den,smoothstep(0.,-.05,d.z));gl_FragColor=vec4(pow(b,vec3(1./1.1)),1.);}` });
    const o = new T3.Mesh(new T3.SphereGeometry(900, 48, 32), m); o.renderOrder = -10; o.frustumCulled = false; return o;
  }

  function vytvor(canvas) {
    let R; try { R = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return null; }
    R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap; R.toneMapping = T3.ACESFilmicToneMapping; R.localClippingEnabled = true;
    const Sc = new T3.Scene(), K = new T3.PerspectiveCamera(36, 1.6, .05, 2500), tex = { parkety: parkety(), latka: latka(), drevo: drevo(), fasada: fasada() }; K.up.set(0, 0, 1);
    const hem = new T3.HemisphereLight(0xdfeaf7, 0x9a8f80, 1), sl = new T3.DirectionalLight(0xffffff, 3), pr = new T3.DirectionalLight(0xcfe0ff, .4); sl.castShadow = true; sl.shadow.mapSize.set(4096, 4096); sl.shadow.bias = -.0004; sl.shadow.normalBias = .012; Sc.add(hem, sl, sl.target, pr);
    const neb = obloha(), kot = new T3.Mesh(new T3.SphereGeometry(1, 24, 16), new T3.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false })), drahy = new T3.Group(), paprsky = new T3.Group(), znacky = new T3.Group(), ruzice = new T3.Group(); Sc.add(neb, kot, drahy, paprsky, znacky, ruzice);
    let d = null, P = null, pk = null, ok = null, veci = [], pohled = 'pokoj', s = { v: 30, a: 180 }, e = V(0, 0, 1), ceka = 0, vybrana = -1, teplo = null, uh = { a: .5, e: .62, d: 9, c: V(0, 0, 0) }, oko = { a: 0, e: .1 }, uv = { a: 2.05, e: .34, d: 105 }; const naZmenu = [], pismeno = {};

    function nastav(nd, NP) {
      const novy = !d || JSON.stringify([d.mistnost.s, d.mistnost.h]) !== JSON.stringify([nd.mistnost.s, nd.mistnost.h]); if (pk) { Sc.remove(pk.g, ok.g); zahod(pk.g); zahod(ok.g); } d = nd; P = NP; pk = pokoj(d, tex); ok = okoli(P, tex); Sc.add(pk.g, ok.g); const m = d.mistnost;
      if (novy) { uh = { a: .5, e: .6, d: Math.max(6, Math.hypot(m.s, m.h, m.v) * 1.8), c: V(m.s / 2, m.h / 2, m.v * .3) }; } veciObnov(); stranyObnov(); podleOkna(); teploObnov(null); druhPohledu();
    }
    function podleOkna() { const o = d.okna[0], w = S.STENY[o ? o.st : 0]; oko.a = Math.atan2(-w.n[0], w.n[1]); }   // pohled kolmo z okna
    function veciObnov() { for (const q of veci) { Sc.remove(q); zahod(q); } veci = d.veci.map((q, i) => { const o = vec(q.t, tex); o.userData.i = i; Sc.add(o); return o; }); veciPoloha(); }
    function veciPoloha() { d.veci.forEach((q, i) => { veci[i].position.set(q.x, q.y, 0); veci[i].rotation.z = q.o * RAD; }); }
    /* světové strany na zemi kolem pokoje */
    function stranyObnov() { if (!d) return;
      zahod(ruzice); ruzice.clear(); const m = d.mistnost, venku = pohled === 'venku', r = venku ? 24 : Math.hypot(m.s, m.h) / 2 + Math.max(.9, m.zed + .5), os = S.osy(d.az), c = [m.s / 2, venku ? -m.zed : m.h / 2], z = venku ? -m.patro + .06 : -.1, en = document.documentElement.lang === 'en';
      const kr = new T3.Mesh(new T3.RingGeometry(r - .012 * r, r, 96), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .32, side: T3.DoubleSide, depthWrite: false })); kr.position.set(c[0], c[1], z); ruzice.add(kr);
      for (const [a, cs, an] of [[0, 'S', 'N'], [90, 'V', 'E'], [180, 'J', 'S'], [270, 'Z', 'W']]) { const t = pismeno[an + en] || (pismeno[an + en] = platno(128, 128, g => { g.font = '600 92px Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = 'rgba(12,18,26,.75)'; g.strokeText(en ? an : cs, 64, 70); g.fillStyle = an === 'S' ? '#ffd166' : '#ffffff'; g.fillText(en ? an : cs, 64, 70); })), E = Math.sin(a * RAD), N = Math.cos(a * RAD), sp = new T3.Sprite(new T3.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.renderOrder = 8; sp.position.set(c[0] + (E * os.x[0] + N * os.x[1]) * r * 1.09, c[1] + (E * os.y[0] + N * os.y[1]) * r * 1.09, z); sp.scale.setScalar(r * .15); ruzice.add(sp); }
    }
    /* dráhy slunce: seznam { body: [{v, a, h?}], barva } */
    let drahyData = []; const RD = 260;
    function nastavDrahy(x) { drahyData = x; zahod(drahy); drahy.clear(); if (!d) return; const c = stredDrah(), r = pohled === 'venku' ? 46 : RD; for (const q of x) { const b = [], hod = []; for (const p of q.body) { if (p.v < -.3) continue; const w = S.smer(d.az, p), v = V(w[0], w[1], w[2]).multiplyScalar(r).add(c); b.push(v); if (p.h !== undefined) hod.push([v, p.h]); } if (b.length < 2) continue; const ln = new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(b), Math.min(160, b.length * 2), r * .0016 * (q.tlust || 1), 5), new T3.MeshBasicMaterial({ color: q.barva, toneMapped: false, transparent: true, opacity: q.pruh || .9 })); drahy.add(ln); for (const [v, h] of hod) { const k = new T3.Mesh(new T3.SphereGeometry(r * .0042, 10, 8), new T3.MeshBasicMaterial({ color: q.barva, toneMapped: false })); k.position.copy(v); drahy.add(k); const t = pismeno['h' + h] || (pismeno['h' + h] = platno(96, 48, g => { g.font = '600 34px Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(12,18,26,.7)'; g.strokeText(h, 48, 25); g.fillStyle = '#fff'; g.fillText(h, 48, 25); })), sp = new T3.Sprite(new T3.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.position.copy(v).add(V(0, 0, r * .028)); const vs = pohled === 'venku' ? .1 : .062; sp.scale.set(r * vs, r * vs / 2, 1); drahy.add(sp); } } }
    const stredDrah = () => { const m = d.mistnost, o = d.okna[0]; if (pohled === 'venku') return V(m.s / 2, -m.zed, -m.patro); const q = S.naStenu(m, o ? o.st : 0, o ? o.x : m.s / 2, 0); return V(q[0], q[1], 1.5); };

    function slunce(ns, info) {
      s = ns; const w = S.smer(d.az, s); e.set(w[0], w[1], w[2]); const den = hladce(-7, 10, s.v), sila = s.v >= S.NIZKO ? S.zareni(s.v) / 900 : 0, nizko = 1 - hladce(2, 22, s.v), m = d.mistnost, venku = pohled !== 'pokoj'; hem.intensity = .16 + den * (venku ? 1.25 : 1.75); hem.color.setHex(den < .5 ? 0x9fb4d8 : 0xdfeaf7); pr.intensity = .06 + den * .22; pr.position.set(m.s, m.h * 2, 6);
      sl.visible = sila > 0; sl.color.setRGB(1, .93 - nizko * .3, .8 - nizko * .5); sl.intensity = Math.pow(sila, .5) * (venku ? 3.3 : 6.5); const c = venku ? V(m.s / 2, 0, -m.patro / 2) : V(m.s / 2, m.h / 2, m.v / 2), r = pohled === 'venku' ? 75 : venku ? 90 : Math.hypot(m.s, m.h, m.v) / 2 + .9; sl.position.copy(c).addScaledVector(e, 320); sl.target.position.copy(c); Object.assign(sl.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 320 + r * 1.6 }); sl.shadow.normalBias = venku ? .06 : .012; sl.shadow.camera.updateProjectionMatrix();
      neb.material.uniforms.s.value.copy(e); neb.material.uniforms.v.value = s.v; const vel = pohled === 'venku' ? 46 : RD; kot.position.copy(stredDrah()).addScaledVector(e, vel); kot.scale.setScalar(pohled === 'venku' ? 1.7 : vel * .0125); kot.visible = venku && s.v > -.6;
      if (ok) for (const q of ok.domy) if (q.strom) q.o.castShadow = !q.strom.listnaty || S.olisten(info.poradi);
      paprskyObnov(info); znackyObnov(info); R.toneMappingExposure = venku ? 1.05 : 1.1; kresli();
    }
    /* viditelné kužely světla: osvětlená část každého okna protažená ve směru paprsků a oříznutá pokojem */
    function paprskyObnov(info) {
      zahod(paprsky); paprsky.clear(); if (pohled !== 'pokoj' || s.v < S.NIZKO) return; const m = d.mistnost, rov = [[1, 0, 0, 0], [-1, 0, 0, m.s], [0, 1, 0, 0], [0, -1, 0, m.h], [0, 0, 1, 0], [0, 0, -1, m.v]].map(q => new T3.Plane(V(q[0], q[1], q[2]), q[3])), sm = [e.x, e.y, e.z], delka = Math.hypot(m.s, m.h, m.v) * 1.1;
      d.okna.forEach((o, i) => {
        const n = 12, w = S.STENY[o.st]; let a0 = 1e9, a1 = -1e9, z0 = 1e9, z1 = -1e9, k = 0; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) { const a = o.x + ((x + .5) / n - .5) * o.s, z = o.p + (y + .5) / n * o.v, q = S.naStenu(m, o.st, a, -.002); if (S.osvit(P, sm, [q[0], q[1], z], info.listi)) { k++; a0 = Math.min(a0, a - o.s / n / 2); a1 = Math.max(a1, a + o.s / n / 2); z0 = Math.min(z0, z - o.v / n / 2); z1 = Math.max(z1, z + o.v / n / 2); } } if (!k) return;
        const r = [[a0, z0], [a1, z0], [a1, z1], [a0, z1]].map(([a, z]) => { const q = S.naStenu(m, o.st, a, 0); return V(q[0], q[1], z); }), f = r.map(b => b.clone().addScaledVector(e, -delka)), b = []; for (let j = 0; j < 4; j++) { const l = (j + 1) % 4; b.push(r[j], r[l], f[l], r[j], f[l], f[j]); }
        const g = new T3.BufferGeometry().setFromPoints(b), mat = new T3.MeshBasicMaterial({ color: sl.color, transparent: true, opacity: .075 * Math.min(1, .35 + k / n / n) * Math.min(1, S.zareni(s.v) / 350 + .25), blending: T3.AdditiveBlending, side: T3.DoubleSide, depthWrite: false, clippingPlanes: rov }); const o3 = new T3.Mesh(g, mat); o3.renderOrder = 5; paprsky.add(o3);
      });
    }
    /* sledovaný bod věci: rozzáří se, když na něj svítí */
    function znackyObnov(info) { zahod(znacky); znacky.clear(); if (pohled !== 'pokoj') return; d.veci.forEach((q, i) => { const b = S.bodVeci(q), sv = info.veci[i], o = new T3.Mesh(new T3.SphereGeometry(sv ? .075 : .045, 16, 12), new T3.MeshBasicMaterial({ color: sv ? 0xffc52e : 0xffffff, transparent: true, opacity: sv ? .95 : i === vybrana ? .8 : .35, depthTest: false, toneMapped: false })); o.renderOrder = 7; o.position.set(...b.p); znacky.add(o); if (i === vybrana) { const t = S.VECI[q.t], r = Math.hypot(t.s, t.h) / 2 + .1, k = new T3.Mesh(new T3.RingGeometry(r, r + .04, 48), new T3.MeshBasicMaterial({ color: 0x6aa6ff, transparent: true, opacity: .9, side: T3.DoubleSide, depthWrite: false })); k.position.set(q.x, q.y, .02); znacky.add(k); } }); }
    /* mapa slunce na podlaze: { a, nx, ny, max } nebo null */
    function teploObnov(t) {
      if (teplo) { Sc.remove(teplo); zahod(teplo); teplo = null; } if (!t) return kresli(); const c = document.createElement('canvas'); c.width = t.nx; c.height = t.ny; const g = c.getContext('2d'), im = g.createImageData(t.nx, t.ny); for (let j = 0; j < t.ny; j++) for (let i = 0; i < t.nx; i++) { const b = t.barva(t.a[j * t.nx + i]), k = ((t.ny - 1 - j) * t.nx + i) * 4; im.data[k] = b[0]; im.data[k + 1] = b[1]; im.data[k + 2] = b[2]; im.data[k + 3] = b[3]; } g.putImageData(im, 0, 0); const x = new T3.CanvasTexture(c); x.colorSpace = T3.SRGBColorSpace; x.nase = true; x.magFilter = T3.LinearFilter; const m = d.mistnost; teplo = new T3.Mesh(new T3.PlaneGeometry(m.s, m.h), new T3.MeshBasicMaterial({ map: x, transparent: true, toneMapped: false, depthWrite: false })); teplo.position.set(m.s / 2, m.h / 2, .008); teplo.renderOrder = 2; Sc.add(teplo); druhPohledu(); kresli();
    }
    function druhPohledu() {
      if (!pk) return; const p = pohled === 'pokoj', v = pohled === 'venku'; neb.visible = !p; ok.zem.visible = !p; for (const q of ok.domy) { q.o.material = p ? ok.stin : q.plny; if (q.hr) q.hr.visible = !p; if (q.vlastni) q.o.visible = v; } pk.g.visible = !v; ok.nas.visible = v; drahy.visible = !p; ruzice.visible = pohled !== 'okno'; znacky.visible = paprsky.visible = p; for (const q of veci) q.visible = p; if (teplo) teplo.visible = p; K.fov = pohled === 'okno' ? 68 : 36;
    }
    function prepni(p) { pohled = p; druhPohledu(); stranyObnov(); nastavDrahy(drahyData); if (p === 'okno') podleOkna(); }

    // ---------------------------------------------------------------- kamera a kreslení
    function kamera() {
      const m = d.mistnost; if (pohled === 'okno') { const o = d.okna[0], w = S.STENY[o ? o.st : 0], q = S.naStenu(m, o ? o.st : 0, o ? o.x + (o.s > 1.1 ? o.s / 4 : 0) : m.s / 2, 0), l = Math.min(.22, (o && o.st % 2 ? m.s : m.h) * .4), z = o ? mez(1.6, o.p + .25, o.p + o.v - .15) : 1.6; K.position.set(q[0] + w.n[0] * l, q[1] + w.n[1] * l, z); K.lookAt(K.position.x + Math.sin(oko.a) * Math.cos(oko.e), K.position.y - Math.cos(oko.a) * Math.cos(oko.e), z + Math.sin(oko.e)); K.near = .05; K.far = 2500; }
      else { const v = pohled === 'venku', u = v ? uv : uh, c = v ? V(m.s / 2, -4, -m.patro / 2 + 3) : uh.c, r = u.d * Math.max(1, 1.45 / K.aspect); K.position.set(c.x + r * Math.cos(u.e) * Math.sin(u.a), c.y + r * Math.cos(u.e) * Math.cos(u.a), c.z + r * Math.sin(u.e)); if (v) K.position.z = Math.max(K.position.z, -m.patro + 2); K.lookAt(c); K.near = v ? 1 : .2; K.far = 2500; }
      K.updateProjectionMatrix(); K.updateMatrixWorld();
    }
    function snimek() {
      ceka = 0; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || !d) return; const pmr = Math.min(window.devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * pmr) || canvas.height !== Math.round(h * pmr)) { R.setPixelRatio(pmr); R.setSize(w, h, false); } K.aspect = w / h; kamera(); let hybe = false;
      for (const q of pk.steny) { const kryje = pohled === 'pokoj' && K.position.clone().sub(q.stred).dot(q.n) < 0, cil = kryje ? .1 : 1; q.op += (cil - q.op) * .25; if (Math.abs(cil - q.op) < .02) q.op = cil; else hybe = true; q.mat.opacity = q.op; q.mat.depthWrite = q.op > .9; q.mat.side = q.op > .9 ? T3.FrontSide : T3.BackSide; }
      R.render(Sc, K); for (const f of naZmenu) f(); if (hybe) kresli();
    }
    const kresli = () => { if (!ceka) ceka = requestAnimationFrame(snimek); };

    // ---------------------------------------------------------------- myš a prsty: věc se táhne po podlaze, jinak se točí pohled
    const prsty = new Map(), pap = new T3.Raycaster(); let roz0 = 0, tah = null; const H = { tah() {}, vyber() {} };
    const paprsek = ev => { const r = canvas.getBoundingClientRect(); pap.setFromCamera(new T3.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), K); return pap; }, naZem = ev => { const p = V(0, 0, 0); return paprsek(ev).ray.intersectPlane(new T3.Plane(V(0, 0, 1), 0), p) ? p : null; };
    const podMysi = ev => { if (pohled !== 'pokoj' || !d) return -1; const x = paprsek(ev).intersectObjects(veci, true)[0]; if (!x) return -1; let o = x.object; while (o && o.userData.i === undefined) o = o.parent; return o ? o.userData.i : -1; };
    canvas.addEventListener('pointerdown', ev => { prsty.set(ev.pointerId, [ev.clientX, ev.clientY]); try { canvas.setPointerCapture(ev.pointerId); } catch (x) { /* syntetická událost */ } const i = prsty.size === 1 ? podMysi(ev) : -1; tah = null; if (i >= 0) { const z = naZem(ev); H.vyber(i); if (z) tah = { i, dx: d.veci[i].x - z.x, dy: d.veci[i].y - z.y }; } });
    canvas.addEventListener('pointermove', ev => {
      const p = prsty.get(ev.pointerId); if (!p) { if (ev.pointerType === 'mouse') canvas.style.cursor = podMysi(ev) >= 0 ? 'move' : ''; return; } const dx = ev.clientX - p[0], dy = ev.clientY - p[1]; prsty.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (prsty.size === 2) { const [a, b] = [...prsty.values()], r = Math.hypot(a[0] - b[0], a[1] - b[1]); if (roz0) blizko(roz0 / r); roz0 = r; tah = null; }
      else if (tah) { const z = naZem(ev); if (z) H.tah(tah.i, mez(z.x + tah.dx, 0, d.mistnost.s), mez(z.y + tah.dy, 0, d.mistnost.h)); return; }
      else if (pohled === 'okno') { oko.a += dx * .003; oko.e = mez(oko.e + dy * .003, -1.2, 1.45); } else { const u = pohled === 'venku' ? uv : uh; u.a += dx * .007; u.e = mez(u.e + dy * .006, pohled === 'venku' ? .02 : .06, 1.52); } kresli();
    });
    for (const u of ['pointerup', 'pointercancel']) canvas.addEventListener(u, ev => { prsty.delete(ev.pointerId); roz0 = 0; if (tah) { H.pusten && H.pusten(); tah = null; } });
    const blizko = k => { if (pohled === 'venku') uv.d = mez(uv.d * k, 18, 400); else if (pohled === 'pokoj') uh.d = mez(uh.d * k, 3, 60); kresli(); };
    canvas.addEventListener('wheel', ev => { if (pohled === 'okno') return; ev.preventDefault(); blizko(Math.exp(ev.deltaY * .0012)); }, { passive: false });
    return {
      nastav, slunce, prepni, kresli, nastavDrahy, teplo: teploObnov, veciObnov, veciPoloha, udalosti: H, naZmenu: f => naZmenu.push(f), vyber: i => { vybrana = i; }, pohled: () => pohled,
      toc(k) { if (pohled === 'okno') oko.a += k; else (pohled === 'venku' ? uv : uh).a -= k; kresli(); }, shora() { if (pohled === 'pokoj') { uh.e = 1.52; uh.a = 0; } else if (pohled === 'venku') { uv.e = 1.5; uv.a = 0; } else { podleOkna(); oko.e = .1; } kresli(); },
      naObraz: b => { const v = V(...b).project(K); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight, v.z < 1]; },
      pixel(x, y) { cancelAnimationFrame(ceka); snimek(); const g = R.getContext(), b = new Uint8Array(4), k = R.getPixelRatio(); g.readPixels(x * k | 0, (canvas.clientHeight - y) * k | 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); return [...b]; },
    };
  }
  window.SVIT_SCENA = { vytvor };
})();
