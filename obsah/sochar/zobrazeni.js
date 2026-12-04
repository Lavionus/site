/* ============================================================
   sochar/zobrazeni.js – kreslení Sochařské dílny (three.js 0.160, klasický skript).
   - síť se kreslí přímo z polí SCH.Sit (bez kopírování), změny vrcholů jdou na GPU po rozsazích
   - matcapy se generují procedurálně (žádné cizí obrázky)
   - kamera „otočný stůl“: kolem cíle, bez převrácení přes pól
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /* ---------- procedurální matcapy ---------- */
  const MATCAPY = {
    hlina:    { nazev: 'Šedá hlína', zakl: [0.74, 0.71, 0.67], amb: 0.18, kd: 0.85, ks: 0.10, lesk: 18, rim: 0.20, obal: 0.35 },
    terakota: { nazev: 'Terakota', zakl: [0.78, 0.47, 0.33], amb: 0.16, kd: 0.86, ks: 0.08, lesk: 14, rim: 0.25, obal: 0.4 },
    modelina: { nazev: 'Modelína', zakl: [0.86, 0.34, 0.28], amb: 0.15, kd: 0.85, ks: 0.22, lesk: 40, rim: 0.18, obal: 0.3 },
    vosk:     { nazev: 'Vosk', zakl: [0.93, 0.84, 0.66], amb: 0.30, kd: 0.70, ks: 0.30, lesk: 30, rim: 0.35, obal: 0.8 },
    kamen:    { nazev: 'Kámen', zakl: [0.62, 0.62, 0.59], amb: 0.14, kd: 0.92, ks: 0.04, lesk: 8, rim: 0.10, obal: 0.15 },
    nefrit:   { nazev: 'Nefrit', zakl: [0.40, 0.68, 0.53], amb: 0.20, kd: 0.75, ks: 0.45, lesk: 60, rim: 0.35, obal: 0.5 },
    kov:      { nazev: 'Kov', zakl: [0.70, 0.72, 0.76], amb: 0.10, kd: 0.45, ks: 0.90, lesk: 70, rim: 0.50, obal: 0.1, pasy: true },
    bila:     { nazev: 'Sádra', zakl: [0.93, 0.93, 0.91], amb: 0.25, kd: 0.80, ks: 0.05, lesk: 10, rim: 0.12, obal: 0.45 },
  };
  function vyrobMatcap(m, vel = 256) {
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    c.width = c.height = vel;
    const g = c.getContext('2d'), img = g.createImageData(vel, vel), D = img.data;
    const norm = v => { const d = Math.hypot(v[0], v[1], v[2]); return [v[0] / d, v[1] / d, v[2] / d]; };
    const L1 = norm([-0.55, 0.65, 0.55]), L2 = norm([0.7, -0.15, 0.35]), H1 = norm([L1[0], L1[1], L1[2] + 1]);
    for (let y = 0; y < vel; y++) for (let x = 0; x < vel; x++) {
      let u = (x + 0.5) / vel * 2 - 1, v = 1 - (y + 0.5) / vel * 2;
      const r = Math.hypot(u, v); if (r > 0.999) { u /= r / 0.999; v /= r / 0.999; }
      const n = [u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))];
      const d1 = n[0] * L1[0] + n[1] * L1[1] + n[2] * L1[2], d2 = n[0] * L2[0] + n[1] * L2[1] + n[2] * L2[2];
      const dif = Math.max(0, (d1 + m.obal) / (1 + m.obal)) + 0.35 * Math.max(0, (d2 + m.obal) / (1 + m.obal));
      let spec = Math.pow(Math.max(0, n[0] * H1[0] + n[1] * H1[1] + n[2] * H1[2]), m.lesk) * m.ks;
      if (m.pasy) spec += 0.25 * Math.pow(Math.max(0, Math.sin(v * 5.5 + 0.6)), 6) + 0.12 * (v > 0 ? v : 0);
      const rim = Math.pow(1 - n[2], 3) * m.rim, ao = 0.82 + 0.18 * n[2];
      for (let k = 0; k < 3; k++) {
        const val = (m.zakl[k] * (m.amb + m.kd * dif) * ao + spec + rim * (0.6 + 0.4 * m.zakl[k]));
        D[(y * vel + x) * 4 + k] = Math.max(0, Math.min(255, Math.pow(Math.min(1, val), 1 / 1.05) * 255));
      }
      D[(y * vel + x) * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  class Zobrazeni {
    constructor(platno) {
      const T = THREE;
      this.platno = platno;
      this.r = new T.WebGLRenderer({ canvas: platno, antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.r.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
      this.scena = new T.Scene();
      this.kamera = new T.PerspectiveCamera(30, 1, 0.1, 5000);
      this.cil = new T.Vector3(0, 0, 0); this.vzdal = 160; this.yaw = 0.5; this.pitch = 0.25;
      this.textury = {};
      const sMaskou = sh => {   // maska ztmaví povrch (atribut „maska“ 0..1) – v matcapu i v PBR
        // barvy vrcholů jsou sRGB (malování, palety) – three.js je bere jako lineární → převést, jinak vyblednou
        sh.vertexShader = 'attribute float maska;\nvarying float vMaska;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMaska = maska;')
          .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\n vColor.rgb = pow(vColor.rgb, vec3(2.2));\n#endif');
        sh.fragmentShader = 'varying float vMaska;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
          '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.22, 0.24, 0.30), clamp(vMaska, 0.0, 1.0) * 0.85);');
      };
      this.matMatcap = new T.MeshMatcapMaterial({ vertexColors: true, flatShading: false });
      this.matMatcap.onBeforeCompile = sMaskou;
      this.matPbr = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
      this.matPbr.onBeforeCompile = sMaskou;
      this.mat = this.matMatcap; this.rezimMat = 'matcap';
      // světla pro PBR: obloha/zem + světlo od kamery
      this.scena.add(new T.HemisphereLight(0xffffff, 0x4a4038, 0.55));
      this.svetlo = new T.DirectionalLight(0xffffff, 1.7); this.svetlo.position.set(-0.6, 0.8, 1);
      this.kamera.add(this.svetlo); this.kamera.add(this.svetlo.target); this.svetlo.target.position.set(0, 0, -1);
      this.scena.add(this.kamera);
      this.matDrat = new T.MeshBasicMaterial({ color: 0x000000, wireframe: true, transparent: true, opacity: 0.18, depthWrite: false });
      this.nastavMatcap('hlina');
      this.geo = null; this.mesh = null; this.drat = null;
      // kurzor štětce (kruh po normále) + zrcadlové kurzory
      this.kurzory = [];
      for (let i = 0; i < 8; i++) {
        const body = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2; body.push(Math.cos(a), Math.sin(a), 0); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(body, 3));
        const m = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: i ? 0.45 : 0.95, depthTest: false });
        const k = new T.Line(g, m); k.renderOrder = 10; k.visible = false;
        const vnitrni = new T.Line(g, new T.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: i ? 0.2 : 0.45, depthTest: false }));
        vnitrni.scale.setScalar(1.02); k.add(vnitrni);
        this.scena.add(k); this.kurzory.push(k);
      }
      // rovina symetrie
      this.rovina = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x4a90d9, transparent: true, opacity: 0.10, side: T.DoubleSide, depthWrite: false }));
      this.rovina.rotation.y = Math.PI / 2; this.rovina.visible = false; this.scena.add(this.rovina);
      this.mrizka = null; this.ukazMrizku = true;
      this.spinave = true; this.snimku = 0; this.fps = 0; this._casy = [];
      this._smycka = this._smycka.bind(this);
      requestAnimationFrame(this._smycka);
      this.priVelikosti();
    }

    _textura(id) {
      const T = THREE;
      if (!this.textury[id]) {
        const tx = new T.CanvasTexture(vyrobMatcap(MATCAPY[id])); tx.colorSpace = T.SRGBColorSpace; this.textury[id] = tx;
      }
      return this.textury[id];
    }
    nastavMatcap(id) {
      if (!MATCAPY[id]) id = 'hlina';
      this.matcap = id;
      if (!this.mapa) { this.matMatcap.matcap = this._textura(id); this.matMatcap.needsUpdate = true; }
      this.pozadej();
    }
    /** Materiál: {rezim: 'matcap' | 'pbr', drsnost 0..1, kov 0..1}. */
    nastavMaterial(m) {
      if (m.drsnost !== undefined) this.matPbr.roughness = m.drsnost;
      if (m.kov !== undefined) this.matPbr.metalness = m.kov;
      if (m.rezim) { this.rezimMat = m.rezim; this.mat = m.rezim === 'pbr' ? this.matPbr : this.matMatcap; }
      if (this.mesh) this.mesh.material = this.mat;
      for (const o of this.ostatni || []) o.mesh.material = this.mat;
      this.pozadej();
    }

    /** Barevná mapa místo barev sochy (Uint8Array r,g,b × nV), null = zpět na barvy sochy. */
    nastavMapu(barvy) {
      const T = THREE;
      this.mapa = barvy || null;
      if (!this.geo) return;
      if (barvy) {
        // stejný atribut znovu (jinak by po každém tahu vznikl nový GL buffer a starý zůstal v paměti GPU)
        if (this.aMapa && this.aMapa.array.length === barvy.length && this.geo.getAttribute('color') === this.aMapa) { this.aMapa.array.set(barvy); this.aMapa.needsUpdate = true; this.pozadej(); return; }
        this.aMapa = new T.BufferAttribute(barvy, 3, true);
        this.geo.setAttribute('color', this.aMapa);
        this.matMatcap.matcap = this._textura('bila');
      } else {
        this.geo.setAttribute('color', this.aBarva);
        this.matMatcap.matcap = this._textura(this.matcap || 'hlina');
      }
      this.matMatcap.needsUpdate = true; this.pozadej();
    }

    /** Naváže síť (nová socha, změna kapacity nebo topologie). */
    navazSit(sit) {
      const T = THREE;
      this.sit = sit;
      if (this.geo) this.geo.dispose();
      const g = this.geo = new T.BufferGeometry();
      this.aPoz = new T.BufferAttribute(sit.poz, 3); this.aPoz.setUsage(T.DynamicDrawUsage);
      this.aNor = new T.BufferAttribute(sit.nor, 3); this.aNor.setUsage(T.DynamicDrawUsage);
      this.aBarva = new T.BufferAttribute(sit.barva, 3, true); this.aBarva.setUsage(T.DynamicDrawUsage);
      this.aMaska = new T.BufferAttribute(sit.maska, 1); this.aMaska.setUsage(T.DynamicDrawUsage);
      g.setAttribute('position', this.aPoz); g.setAttribute('normal', this.aNor);
      g.setAttribute('color', this.aBarva); g.setAttribute('maska', this.aMaska);
      g.setIndex(new T.BufferAttribute(sit.tri, 1));
      g.setDrawRange(0, sit.nT * 3);
      g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);   // nepočítat (síť se mění), nevyřazovat
      if (!this.mesh) {
        this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scena.add(this.mesh);
        this.drat = new T.Mesh(g, this.matDrat); this.drat.frustumCulled = false; this.drat.visible = false; this.scena.add(this.drat);
      } else { this.mesh.geometry = g; this.drat.geometry = g; }
      this._kapVerze = sit.kapVerze; this._verze = sit.verze;
      if (this.mapa) { this.mapa = null; this.matMatcap.matcap = this._textura(this.matcap || 'hlina'); this.matMatcap.needsUpdate = true; }
      this.obnovMrizku();
      this.pozadej();
    }

    /** Ostatní (neaktivní) tělesa: [{sit}] – kreslí se stejným materiálem, nesochají se. */
    nastavOstatni(seznam) {
      const T = THREE;
      for (const o of this.ostatni || []) { this.scena.remove(o.mesh); o.mesh.geometry.dispose(); }
      this.ostatni = seznam.map(t => {
        const s = t.sit, g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(s.poz, 3)); g.setAttribute('normal', new T.BufferAttribute(s.nor, 3));
        g.setAttribute('color', new T.BufferAttribute(s.barva, 3, true)); g.setAttribute('maska', new T.BufferAttribute(s.maska, 1));
        g.setIndex(new T.BufferAttribute(s.tri, 1)); g.setDrawRange(0, s.nT * 3);
        g.boundingSphere = new T.Sphere(new T.Vector3(), 1e6);
        const mesh = new T.Mesh(g, this.mat); mesh.frustumCulled = false; this.scena.add(mesh);
        return { mesh, sit: s };
      });
      this.pozadej();
    }
    _obal() { return this.obalSceny ? this.obalSceny() : this.sit.obal(); }

    /** Po změně vrcholů: pošle na GPU jen dotčené rozsahy (pole indexů vrcholů). */
    obnovVrcholy(vrcholy, co = { poz: true }) {
      const s = this.sit;
      if (!s) return;
      if (s.kapVerze !== this._kapVerze || s.verze !== this._verze) return this.navazSit(s);
      const atr = [];
      if (co.poz) atr.push([this.aPoz, 3], [this.aNor, 3]);
      if (co.maska) atr.push([this.aMaska, 1]);
      if (co.barva) atr.push([this.aBarva, 3]);
      if (!vrcholy || vrcholy.length > s.nV * 0.3) {
        for (const [a] of atr) { a.clearUpdateRanges(); a.needsUpdate = true; }
      } else if (vrcholy.length) {
        const ser = Uint32Array.from(vrcholy).sort(), rozsahy = [];
        let z = ser[0], k = ser[0];
        for (let i = 1; i < ser.length; i++) { const v = ser[i]; if (v - k > 256) { rozsahy.push([z, k]); z = v; } k = v; }
        rozsahy.push([z, k]);
        for (const [a, sl] of atr) {
          for (const [z0, k0] of rozsahy) a.addUpdateRange(z0 * sl, (k0 - z0 + 1) * sl);
          a.needsUpdate = true;
        }
      }
      this.pozadej();
    }
    /** Změna topologie jen v části sítě: pošle změněné trojúhelníky a jejich vrcholy (+ další vrcholy). */
    obnovTopologiiCast(trojuhelniky, vrcholy) {
      const s = this.sit;
      if (!s || s.kapVerze !== this._kapVerze || trojuhelniky.length > s.nT * 0.25) return this.obnovTopologii();
      const T = s.tri, rozsahy = (pole, mez) => {
        const ser = Uint32Array.from(pole).sort(), r = []; if (!ser.length) return r;
        let z = ser[0], k = ser[0];
        for (let i = 1; i < ser.length; i++) { const v = ser[i]; if (v - k > mez) { r.push([z, k]); z = v; } k = v; }
        r.push([z, k]); return r;
      };
      const vr = new Set(vrcholy);
      for (const t of trojuhelniky) { vr.add(T[t * 3]); vr.add(T[t * 3 + 1]); vr.add(T[t * 3 + 2]); }
      const ix = this.geo.index;
      for (const [z, k] of rozsahy(trojuhelniky, 128)) ix.addUpdateRange(z * 3, (k - z + 1) * 3);
      ix.needsUpdate = true;
      const rv = rozsahy([...vr], 256);
      for (const [a, sl] of [[this.aPoz, 3], [this.aNor, 3], [this.aBarva, 3], [this.aMaska, 1]]) {
        for (const [z, k] of rv) a.addUpdateRange(z * sl, (k - z + 1) * sl);
        a.needsUpdate = true;
      }
      this.geo.setDrawRange(0, s.nT * 3); this._verze = s.verze;
      this.pozadej();
    }
    /** Po změně počtu trojúhelníků bez realokace. */
    obnovTopologii() {
      const s = this.sit;
      if (s.kapVerze !== this._kapVerze) return this.navazSit(s);
      this.geo.index.needsUpdate = true; this.geo.setDrawRange(0, s.nT * 3);
      for (const a of [this.aPoz, this.aNor, this.aBarva, this.aMaska]) { a.clearUpdateRanges(); a.needsUpdate = true; }
      this._verze = s.verze; this.pozadej();
    }

    obnovMrizku() {
      const T = THREE;
      if (this.mrizka) { this.scena.remove(this.mrizka); this.mrizka.geometry.dispose(); this.mrizka = null; }
      if (!this.sit || !this.ukazMrizku) return;
      const o = this._obal(), vel = Math.max(o.max[0] - o.min[0], o.max[2] - o.min[2]);
      const krok = vel > 400 ? 50 : vel > 120 ? 10 : 5, n = Math.ceil(vel * 2.2 / krok / 2) * 2;
      this.mrizka = new T.GridHelper(n * krok, n, 0x888888, 0x888888);
      this.mrizka.material.transparent = true; this.mrizka.material.opacity = 0.22;
      this.mrizka.position.set((o.max[0] + o.min[0]) / 2, o.min[1] - 0.01, (o.max[2] + o.min[2]) / 2);
      this.scena.add(this.mrizka); this.pozadej();
      this.umistiReference();
    }

    /* ---------- referenční obrázky (deska za sochou, viditelná jen z dané strany) ---------- */
    /**
     * strana 'zepredu' | 'zboku' | 'shora'; r = {obraz (img/canvas), vyska mm (0 = výška sochy), posun [u, v] mm
     * (vodorovně a svisle na obrazovce), pruhl 0..1, zrcadlit, pres (přes sochu, ne za ní)} nebo null = odebrat.
     */
    nastavReferenci(strana, r) {
      const T = THREE; this.reference = this.reference || {};
      const st = this.reference[strana];
      if (st && (!r || st.r.obraz !== r.obraz)) {
        this.scena.remove(st.mesh); st.mesh.geometry.dispose(); st.mesh.material.map.dispose(); st.mesh.material.dispose();
        delete this.reference[strana];
      }
      if (r && r.obraz) {
        let x = this.reference[strana];
        if (!x) {
          const tx = new T.Texture(r.obraz); tx.colorSpace = T.SRGBColorSpace; tx.needsUpdate = true;
          const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: T.DoubleSide }));
          m.frustumCulled = false; this.scena.add(m);
          x = this.reference[strana] = { mesh: m, r };
        }
        x.r = r;
        x.mesh.material.depthTest = !r.pres; x.mesh.renderOrder = r.pres ? 5 : -1; x.mesh.material.needsUpdate = true;
      }
      this.umistiReference();
    }
    /** Poloha a velikost desek podle obalu scény (volá se i po změně sochy – obnovMrizku). */
    umistiReference() {
      if (!this.reference) return;
      const o = this.sit ? this._obal() : { min: [-30, -30, -30], max: [30, 30, 30] }, c = [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2);
      const vel = Math.max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]), okraj = 0.08 * vel + 2;
      for (const [strana, x] of Object.entries(this.reference)) {
        const r = x.r, im = r.obraz, pomer = (im.naturalWidth || im.width || 1) / (im.naturalHeight || im.height || 1);
        const hl = strana === 'shora' ? o.max[2] - o.min[2] : o.max[1] - o.min[1], h = r.vyska > 0 ? r.vyska : hl || 50, w = h * pomer, m = x.mesh, u = r.posun[0], v = r.posun[1];
        m.scale.set(w * (r.zrcadlit ? -1 : 1), h, 1); m.rotation.set(0, 0, 0);
        if (strana === 'zepredu') { m.position.set(c[0] + u, o.min[1] + h / 2 + v, r.pres ? o.max[2] + okraj : o.min[2] - okraj); x.n = [0, 0, 1]; }
        else if (strana === 'zboku') { m.rotation.y = Math.PI / 2; m.position.set(r.pres ? o.max[0] + okraj : o.min[0] - okraj, o.min[1] + h / 2 + v, c[2] - u); x.n = [1, 0, 0]; }
        else { m.rotation.x = -Math.PI / 2; m.position.set(c[0] + u, r.pres ? o.max[1] + okraj : o.min[1] - okraj, c[2] - v); x.n = [0, 1, 0]; }
      }
      this.pozadej();
    }
    /** Zeslabení podle směru kamery: deska je vidět jen při pohledu zhruba z její strany. */
    _zeslabReference() {
      if (!this.reference) return;
      const p = this._poloha().sub(this.cil).normalize();
      for (const x of Object.values(this.reference)) {
        const d = p.x * x.n[0] + p.y * x.n[1] + p.z * x.n[2], t = Math.max(0, Math.min(1, (d - 0.55) / 0.35));
        x.mesh.material.opacity = x.r.pruhl * t * t * (3 - 2 * t); x.mesh.visible = x.mesh.material.opacity > 0.01;
      }
    }

    nastavDrat(ano) { if (this.drat) this.drat.visible = !!ano; this.pozadej(); }

    /** Rovina symetrie: normála n (osa rámce zrcadla), bod stred; umístí se k obalu sochy. */
    nastavRovinu(viditelna, osa = 0, stred = [0, 0, 0], osy = null) {
      const T = THREE, o = this.sit ? this._obal() : { min: [-30, -30, -30], max: [30, 30, 30] };
      const vel = Math.max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]) * 1.3;
      const n = osy ? osy[osa] : [osa === 0 ? 1 : 0, osa === 1 ? 1 : 0, osa === 2 ? 1 : 0];
      this.rovina.visible = viditelna;
      this.rovina.scale.set(vel, vel, 1);
      this.rovina.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(n[0], n[1], n[2]).normalize());
      const c = [0, 1, 2].map(j => (o.max[j] + o.min[j]) / 2), d = (c[0] - stred[0]) * n[0] + (c[1] - stred[1]) * n[1] + (c[2] - stred[2]) * n[2];
      this.rovina.position.set(c[0] - d * n[0], c[1] - d * n[1], c[2] - d * n[2]);   // střed sochy promítnutý do roviny
      this.pozadej();
    }

    /** Kurzory: pole {bod, normala, r, hlavni}; prázdné pole = skrýt. */
    nastavKurzory(seznam) {
      const T = THREE, z = new T.Vector3(0, 0, 1);
      this.kurzory.forEach((k, i) => {
        const c = seznam[i]; k.visible = !!c; if (!c) return;
        k.position.set(c.bod[0], c.bod[1], c.bod[2]);
        k.quaternion.setFromUnitVectors(z, new T.Vector3(c.normala[0], c.normala[1], c.normala[2]).normalize());
        k.scale.setScalar(c.r);
        k.material.color.set(c.barva || 0xffffff);
      });
      this.pozadej();
    }

    /* ---------- kamera ---------- */
    _poloha() {
      const cp = Math.cos(this.pitch);
      return new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.vzdal).add(this.cil);
    }
    _aktualizujKameru() {
      const k = this.kamera;
      k.position.copy(this._poloha()); k.up.set(0, 1, 0); k.lookAt(this.cil);
      k.near = Math.max(0.05, this.vzdal / 200); k.far = this.vzdal * 50; k.updateProjectionMatrix();
    }
    orbit(dx, dy) {
      this.yaw -= dx * 0.008;
      this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + dy * 0.008));
      this.pozadej();
    }
    pan(dx, dy) {
      const k = this.kamera, h = this.platno.clientHeight || 1;
      const mm = 2 * this.vzdal * Math.tan(k.fov * Math.PI / 360) / h;
      const prava = new THREE.Vector3().setFromMatrixColumn(k.matrixWorld, 0), nahoru = new THREE.Vector3().setFromMatrixColumn(k.matrixWorld, 1);
      this.cil.addScaledVector(prava, -dx * mm).addScaledVector(nahoru, dy * mm);
      this.pozadej();
    }
    /** Přiblížení k bodu pod ukazatelem (bod ve světě nebo null). */
    zoom(faktor, bod) {
      const nova = Math.max(2, Math.min(5000, this.vzdal * faktor));
      if (bod) { const p = new THREE.Vector3(bod[0], bod[1], bod[2]); this.cil.lerp(p, 1 - nova / this.vzdal); }
      this.vzdal = nova; this.pozadej();
    }
    pohled(jm) {
      const P = { iso: [0.6, 0.35], zepredu: [0, 0], shora: [0, 1.5499], zboku: [Math.PI / 2, 0], zezadu: [Math.PI, 0], zespodu: [0, -1.5499], zleva: [-Math.PI / 2, 0] }[jm];
      if (P) { this.yaw = P[0]; this.pitch = P[1]; this.pozadej(); }
    }
    vycentruj() {
      if (!this.sit) return;
      const o = this._obal();
      this.cil.set((o.min[0] + o.max[0]) / 2, (o.min[1] + o.max[1]) / 2, (o.min[2] + o.max[2]) / 2);
      const r = Math.hypot(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]) / 2;
      this.vzdal = r / Math.sin(this.kamera.fov * Math.PI / 360) * 1.15;
      this.pozadej();
    }

    /** Paprsek z bodu obrazovky (clientX/Y) ve světových souřadnicích. */
    paprsek(cx, cy) {
      this._aktualizujKameru();
      const b = this.platno.getBoundingClientRect();
      const x = (cx - b.left) / b.width * 2 - 1, y = -(cy - b.top) / b.height * 2 + 1;
      const k = this.kamera, o = k.position.clone(), d = new THREE.Vector3(x, y, 0.5).unproject(k).sub(o).normalize();
      return { o: [o.x, o.y, o.z], d: [d.x, d.y, d.z] };
    }
    /** Kolik mm odpovídá jednomu CSS pixelu v hloubce bodu. */
    mmNaPixel(bod) {
      const k = this.kamera, h = this.platno.clientHeight || 1;
      const v = new THREE.Vector3(bod[0], bod[1], bod[2]).sub(k.position), smer = new THREE.Vector3(); k.getWorldDirection(smer);
      const hloubka = Math.max(k.near, v.dot(smer));
      return 2 * hloubka * Math.tan(k.fov * Math.PI / 360) / h;
    }
    /** Promítnutí bodu světa na obrazovku (CSS px vůči plátnu). */
    naObrazovku(bod) {
      const v = new THREE.Vector3(bod[0], bod[1], bod[2]).project(this.kamera), b = this.platno.getBoundingClientRect();
      return [(v.x + 1) / 2 * b.width, (1 - v.y) / 2 * b.height];
    }

    priVelikosti() {
      const w = this.platno.clientWidth || 300, h = this.platno.clientHeight || 200;
      this.r.setSize(w, h, false); this.kamera.aspect = w / h; this.pozadej();
    }
    pozadej() { this.spinave = true; }
    _smycka(t) {
      requestAnimationFrame(this._smycka);
      if (!this.spinave) return;
      this.spinave = false;
      const w = this.platno.clientWidth, h = this.platno.clientHeight;
      if (w && h && (Math.abs(this.r.domElement.width - Math.round(w * this.r.getPixelRatio())) > 1 || Math.abs(this.r.domElement.height - Math.round(h * this.r.getPixelRatio())) > 1)) this.priVelikosti();
      this._aktualizujKameru();
      this._zeslabReference();
      this.r.render(this.scena, this.kamera);
      this.snimku++;
      this._casy.push(t); while (this._casy.length && t - this._casy[0] > 1000) this._casy.shift();
      this.fps = this._casy.length;
    }
  }

  SCH.MATCAPY = MATCAPY;
  SCH.vyrobMatcap = vyrobMatcap;
  SCH.Zobrazeni = Zobrazeni;
})();
