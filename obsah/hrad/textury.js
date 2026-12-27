/* Kamenný pán – textury. Předkreslené jsou v textury_data.js (kreslí je tools/hrad_textury.py); tady se při startu rozloží
   do dvou polí textur 512 × 512 × počet vrstev – uPole (barva kolem 0,8 + výška nebo průhlednost v alfa)
   a uNorm (sklon povrchu xy + výška). Barvu materiálu dodá vrchol. Nic se nečte zpět, takže nevadí ochrana proti otiskům. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const V = 512;
  const VRSTVY = { HLADKA: 0, PRKNA: 1, KMEN: 2, LOMOVY: 3, KVADRY: 4, SINDEL: 5, DOSKY: 6, OMITKA: 7, HLINA: 8, SKALA: 9, KAZ: 10, TRAVA: 11, TASKY: 12, LISTI: 13, JEHLICI: 14, TRS: 15, TEREN: 16, VODA: 17, KVETY: 18 };
  const POCET = 19;
  // síla reliéfu po vrstvách
  const RELIEF = [0.6, 1.5, 2.6, 3.4, 2.2, 3.2, 2.4, 1.1, 2.4, 4.2, 0, 2.6, 3.4, 0, 0, 0, 2.0, 2.2, 0];

  const NORMALY = `precision highp float; precision highp sampler2DArray; varying vec2 vUv; uniform sampler2DArray uA; uniform int uK; uniform float uSila;
    float v(ivec2 q){ return texelFetch(uA,ivec3((q+${V})&${V - 1},uK),0).a; }
    void main(){ ivec2 q=ivec2(gl_FragCoord.xy); float a=v(q); vec2 d=vec2((v(q-ivec2(1,0))-v(q+ivec2(1,0)))*.7+(v(q-ivec2(2,0))-v(q+ivec2(2,0)))*.3,(v(q-ivec2(0,1))-v(q+ivec2(0,1)))*.7+(v(q-ivec2(0,2))-v(q+ivec2(0,2)))*.3)*uSila; vec3 n=normalize(vec3(d,1.)); gl_FragColor=vec4(n.xy*.5+.5,a,1.); }`;

  // celoplošné kreslení do textury (sdílí ho i scéna: pečení terénu a závěrečný průchod)
  function platno(THREE, R3) {
    const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); const m = new THREE.Mesh(g); m.frustumCulled = false; sc.add(m);
    const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    return { mat: (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false }),
      kresli(mat, cil, vrstva, vyrez) { m.material = mat; if (vyrez) { cil.scissor.set(...vyrez); cil.scissorTest = true; } const p = R3.getRenderTarget(), a = R3.autoClear, s = R3.shadowMap.needsUpdate; R3.shadowMap.needsUpdate = false; R3.autoClear = false; R3.setRenderTarget(cil || null, vrstva || 0); R3.render(sc, kam); R3.setRenderTarget(p); R3.autoClear = a; R3.shadowMap.needsUpdate = s; if (vyrez) cil.scissorTest = false; } };
  }
  function pole(THREE, n) { const r = new THREE.WebGLArrayRenderTarget(V, V, n, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType }); const t = r.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = false; t.anisotropy = 4; return r; }
  function mipy(R3, t) { const gl = R3.getContext(), c = t.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(c, R3.properties.get(t).__webglTexture); gl.generateMipmap(c); R3.resetState(); }

  // předkreslený atlas (textury_data.js) se rozloží do vrstev; než se obrázek načte, jsou vrstvy jednolité
  const ROZLOZ = `precision highp float; precision highp int; varying vec2 vUv; uniform sampler2D uB,uH; uniform int uK; uniform float uJe;
    void main(){ if(uJe<.5){ gl_FragColor=vec4(.8,.8,.8,uK==13||uK==14||uK==15||uK==18?0.:.5); return; } ivec2 q=ivec2(gl_FragCoord.xy)+ivec2((uK%5)*${V},(3-uK/5)*${V}); gl_FragColor=vec4(texelFetch(uB,q,0).rgb,texelFetch(uH,q,0).r); }`;

  // → { uPole, uNorm, obnov() }; hotovo() se zavolá po načtení, obnov po ztrátě kontextu
  function vytvor(THREE, R3, P, hotovo) {
    const a = pole(THREE, POCET), b = pole(THREE, POCET), mA = P.mat(ROZLOZ, { uK: { value: 0 }, uB: { value: null }, uH: { value: null }, uJe: { value: 0 } }), mN = P.mat(NORMALY, { uA: { value: a.texture }, uK: { value: 0 }, uSila: { value: 1 } }), T = {};
    function obnov() { for (let k = 0; k < POCET; k++) { mA.uniforms.uK.value = k; P.kresli(mA, a, k); } mipy(R3, a.texture); for (let k = 0; k < POCET; k++) { mN.uniforms.uK.value = k; mN.uniforms.uSila.value = RELIEF[k]; P.kresli(mN, b, k); } mipy(R3, b.texture); for (const i in T) T[i].dispose(); }
    obnov(); const D = H.TexturyData; if (D) Promise.all(['barva', 'vyska'].map(k => new Promise((ok, ne) => { const o = new Image(); o.onload = () => { const t = T[k] = new THREE.Texture(o); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; ok(t); }; o.onerror = ne; o.src = D[k]; }))).then(([x, y]) => { mA.uniforms.uB.value = x; mA.uniforms.uH.value = y; mA.uniforms.uJe.value = 1; obnov(); if (hotovo) hotovo(); }).catch(() => { if (hotovo) hotovo(); });
    return { uPole: a.texture, uNorm: b.texture, obnov };
  }
  H.Textury = { vytvor, platno, mipy, VRSTVY, V, POCET };
})(typeof window !== 'undefined' ? window : globalThis);
