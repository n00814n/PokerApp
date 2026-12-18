// Gemeinsame Grafik-Bausteine: Casino-Lichtumgebung für Spiegelungen, Metall-Materialien und Bloom.
import * as THREE from "three";

/* ---------- Casino-Lichtumgebung ----------
   Statt einer HDR-Datei bauen wir einen kleinen dunklen Raum mit warmen Lampen, Softboxen und grünem Filz.
   Daraus berechnet PMREM eine Umgebungs-Textur, in der sich Gold und Chrom realistisch spiegeln. */
function casinoScene() {
  const s = new THREE.Scene();
  const basic = (r, g, b) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.setRGB(r, g, b); return m; };
  const room = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), basic(0.035, 0.022, 0.014));
  room.material.side = THREE.BackSide; room.position.y = 3; s.add(room);
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), basic(0.004, 0.03, 0.015));
  felt.rotation.x = -Math.PI / 2; felt.position.y = -2.8; s.add(felt);
  const panel = (w, h, pos, look, r, g, b) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(r, g, b));
    m.position.set(...pos); m.lookAt(...look); s.add(m);
  };
  // Hängelampen über dem Tisch
  for (const x of [-5, 0, 5]) panel(3.2, 1.1, [x, 8.8, 0], [x, 0, 0], 14, 10.5, 6.5);
  // große warme Softbox vorne links, kühle Kante hinten rechts
  panel(6, 4, [-9, 3.5, 8], [0, 0, 0], 5.5, 4.6, 3.4);
  panel(2.2, 6, [10, 2.5, -7], [0, 0, 0], 2.0, 2.4, 3.0);
  // goldener Widerschein an der Bande und ein heller Streifen für lange Glanzlinien
  panel(22, 0.6, [0, -0.6, -11.5], [0, -0.6, 0], 1.6, 0.95, 0.35);
  panel(0.35, 9, [-11.5, 3, -2], [0, 3, -2], 9, 8.5, 7.5);
  // kleine, sehr helle Punkte für funkelnde Glanzlichter
  for (const [x, y, z] of [[-3, 6, 9], [6, 7, 6], [2, 9, -6], [-8, 5, -6], [9, 4, 2]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), basic(30, 27, 22));
    b.position.set(x, y, z); s.add(b);
  }
  return s;
}
const envCache = new WeakMap();
export function casinoEnv(renderer) {
  let t = envCache.get(renderer);
  if (!t) {
    const pm = new THREE.PMREMGenerator(renderer);
    const sc = casinoScene();
    t = pm.fromScene(sc, 0.02).texture;
    pm.dispose();
    sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    envCache.set(renderer, t);
  }
  return t;
}

/* ---------- Metalle ---------- */
export const GOLD_LINEAR = new THREE.Color().setRGB(1.0, 0.766, 0.336);   // physikalisch: Reflexionsfarbe von Gold
export const GOLD_SRGB = "#" + GOLD_LINEAR.getHexString(THREE.SRGBColorSpace);
export const goldMaterial = (roughness = 0.2) => new THREE.MeshPhysicalMaterial({ color: GOLD_LINEAR, metalness: 1, roughness, clearcoat: 0.35, clearcoatRoughness: 0.08 });
export const chromeMaterial = (roughness = 0.08) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.92, 0.93, 0.95), metalness: 1, roughness });

export function setupRenderer(renderer, exposure = 1) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.setClearColor(0x000000, 0);
}

/* ---------- Bloom ----------
   Szene in ein HDR-Zwischenbild rendern, helle Stellen herausfiltern, mehrfach verkleinern und weichzeichnen
   und wieder aufaddieren. Anders als der Standard-Bloom von Three.js bleibt der Hintergrund durchsichtig. */
const FS_GEO = new THREE.BufferGeometry();
FS_GEO.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
FS_GEO.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const FS_CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VS = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const passOpts = { depthTest: false, depthWrite: false, toneMapped: false };

export class Bloom {
  constructor(renderer, { threshold = 1.0, strength = 0.7, levels = 5, samples = 4 } = {}) {
    this.r = renderer; this.threshold = threshold; this.strength = strength; this.levels = levels; this.samples = samples;
    const ext = renderer.extensions;
    this.type = ext.has("EXT_color_buffer_float") || ext.has("EXT_color_buffer_half_float") ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(FS_GEO); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.down = new THREE.ShaderMaterial({ ...passOpts, vertexShader: VS,
      uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 }, first: { value: 0 } },
      fragmentShader: `uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold; uniform float first; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tSrc, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + texel * vec2(1.0, -1.0)).rgb
                 + texture2D(tSrc, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + texel * vec2(1.0, 1.0)).rgb;
          c *= 0.25;
          if (first > 0.5) {
            float br = max(c.r, max(c.g, c.b));
            float knee = clamp(br - threshold + 0.4, 0.0, 0.8); knee = knee * knee / 1.6;
            c *= max(knee, br - threshold) / max(br, 1e-4);
          }
          gl_FragColor = vec4(c, 1.0);
        }` });
    this.up = new THREE.ShaderMaterial({ ...passOpts, vertexShader: VS, blending: THREE.AdditiveBlending,
      uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D tSrc; uniform vec2 texel; varying vec2 vUv;
        vec3 s(vec2 o) { return texture2D(tSrc, vUv + texel * o).rgb; }
        void main() {
          vec3 c = s(vec2(0.0)) * 4.0 + (s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0))) * 2.0
                 + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0));
          gl_FragColor = vec4(c / 16.0, 1.0);
        }` });
    this.comp = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tScene: { value: null }, tBloom: { value: null }, strength: { value: 0 } },
      fragmentShader: `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float strength; varying vec2 vUv;
        void main() {
          vec4 sc = texture2D(tScene, vUv);
          vec3 b = texture2D(tBloom, vUv).rgb * strength;
          float a = clamp(max(sc.a, max(b.r, max(b.g, b.b))), 0.0, 1.0);
          gl_FragColor = vec4(sc.rgb + b, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(a));
        }` });
    this.w = 0; this.h = 0; this.mips = [];
  }
  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.dispose(); this.w = w; this.h = h;
    const o = { type: this.type, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: this.type, samples: this.samples });
    this.mips = [];
    for (let i = 0; i < this.levels; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), o));
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, FS_CAM); }
  // rendert die Szene samt Bloom auf den Bildschirm; vp = Ausschnitt in Canvas-Pixeln (optional)
  render(scene, camera, vp) {
    const r = this.r, autoClear = r.autoClear, scissor = r.getScissorTest();
    const clear = new THREE.Color(); r.getClearColor(clear); const clearA = r.getClearAlpha();
    r.setScissorTest(false);
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    r.autoClear = false;
    let src = this.rt;
    this.mips.forEach((m, i) => {
      const u = this.down.uniforms;
      u.tSrc.value = src.texture; u.texel.value.set(1 / src.width, 1 / src.height);
      u.threshold.value = this.threshold; u.first.value = i === 0 ? 1 : 0;
      r.setRenderTarget(m); r.clear(); this.pass(this.down, m);
      src = m;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      const u = this.up.uniforms, m = this.mips[i];
      u.tSrc.value = m.texture; u.texel.value.set(1 / m.width, 1 / m.height);
      this.pass(this.up, this.mips[i - 1]);
    }
    const u = this.comp.uniforms;
    u.tScene.value = this.rt.texture; u.tBloom.value = this.mips[0].texture; u.strength.value = this.strength;
    r.setRenderTarget(null);
    if (vp) { r.setViewport(vp.x, vp.y, vp.w, vp.h); r.setScissor(vp.x, vp.y, vp.w, vp.h); r.setScissorTest(true); }
    r.clear();
    this.quad.material = this.comp; r.render(this.scene, FS_CAM);
    r.autoClear = autoClear; r.setScissorTest(scissor); r.setClearColor(clear, clearA);
  }
  dispose() { if (this.rt) this.rt.dispose(); this.mips.forEach(m => m.dispose()); this.mips = []; }
}
