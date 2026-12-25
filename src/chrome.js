// Lebendiges Chrom: Gold- und Silberflächen, die ihre Umgebung wirklich spiegeln.
// Ein gemeinsamer WebGL-Renderer zeichnet alle sichtbaren Metallteile in ein Sammelbild (Atlas) und kopiert sie
// in kleine Canvas-Elemente in den Tasten. Neu gezeichnet wird nur, wenn sich etwas bewegt: Neigen, Scrollen, Tippen.
import * as THREE from "three";
import { ENV_GLSL, studioEnv } from "./studio.js";
import { setupRenderer } from "./gfx.js";
import { onTilt, tilt, refresh, nudge } from "./tilt.js";
import { coinScene, spadeScene } from "./metal.js";

/* ---------- Flächen: polierter Barren mit geschliffener Fase, Spiegelung pro Pixel berechnet ---------- */
const FRAG = `
precision highp float;
uniform vec2 uSize;     // Größe in CSS-Pixeln
uniform float uRadius, uBead, uSilver, uHollow, uScale;
uniform vec2 uTilt, uPos, uCenter;
varying vec2 vUv;
${ENV_GLSL}
float sdf(vec2 p, vec2 h, float r) { vec2 q = abs(p) - (h - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec2 dir(vec2 p, vec2 h, float r) {
  vec2 q = abs(p) - (h - r), s = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
  if (q.x > 0.0 && q.y > 0.0) return normalize(q) * s;
  return q.x > q.y ? vec2(s.x, 0.0) : vec2(0.0, s.y);
}
// polierte, ebene Fläche: gerade Bänder mit harter Kante wie im Goldtitel, keine Wellen
float faceLight(vec2 p, vec2 h) {
  float v = p.y / h.y;
  float hz = 0.40 - uTilt.y * 0.85 - uPos.y * 0.10;                  // Horizontlinie, wandert beim Kippen
  float up = mix(1.75, 0.66, smoothstep(0.0, 0.85, v - hz));          // Himmel: über der Linie gleißend
  float down = mix(0.32, 0.92, smoothstep(0.0, 1.25, hz - v));       // Boden: unter der Linie satt, nach unten heller
  return mix(down, up, smoothstep(-0.012, 0.012, v - hz));
}
// Lichtleisten schräg über den ganzen Bildschirm: benachbarte Tasten fangen dasselbe Licht nacheinander ein
float streak(vec2 p) {
  float s = uCenter.x + p.x + 0.55 * (uCenter.y + p.y) - uTilt.x * 330.0;
  s = mod(s, 310.0) - 155.0;
  float e = 0.8;
  return eBand(s, -11.0, 11.0, e) + 0.75 * eBand(s, 17.0, 21.0, e);
}
vec3 shade(vec2 p) {
  vec2 h = uSize * 0.5;
  float r = min(uRadius, min(h.x, h.y));
  float t = -sdf(p, h, r);                       // Abstand zum Rand nach innen
  vec2 g = dir(p, h, r);
  vec3 F0 = mix(vec3(1.0, 0.57, 0.10), vec3(0.93, 0.95, 0.98), uSilver);
  float glint = streak(p);
  if (t < uBead || uHollow > 0.5) {              // geschliffene Fase mit klaren Facetten
    float outer = uHollow > 0.5 ? step(t, uBead * 0.55) : 1.0;
    vec2 n = g * mix(-0.46, 0.50, outer);
    vec3 N = vec3(n, sqrt(1.0 - dot(n, n)));
    vec3 R = vec3(2.0 * N.z * N.xy, 2.0 * N.z * N.z - 1.0);
    float ay = uTilt.x * 0.95 + uPos.x * 0.35, ax = uTilt.y * 0.62;
    R.yz = mat2(cos(ax), sin(ax), -sin(ax), cos(ax)) * R.yz;
    R.xz = mat2(cos(ay), sin(ay), -sin(ay), cos(ay)) * R.xz;
    return (max(chromeEnv(R), vec3(0.10)) + glint * 5.0) * F0;
  }
  float f = t - uBead;
  float groove = mix(0.30, 1.0, smoothstep(0.0, 1.1, f));            // feine dunkle Fuge trennt Fase und Fläche
  vec3 c = faceLight(p, h) * F0;
  c += glint * mix(vec3(1.6, 1.2, 0.45), vec3(1.25), uSilver);
  return c * groove;
}
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdf(p, uSize * 0.5, min(uRadius, min(uSize.x, uSize.y) * 0.5));
  float px = 1.0 / uScale;
  float a = clamp(0.5 - d / px, 0.0, 1.0);
  if (uHollow > 0.5) a *= clamp(0.5 + (d + uBead) / px, 0.0, 1.0);
  if (a <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 c = vec3(0.0);
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) c += shade(p + (vec2(float(i), float(j)) - 0.5) * 0.5 * px);
  c *= 0.25;
  c = 1.0 - exp(-c * 1.45);                      // Lichter laufen weich ins Weiße
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)) * a, a);
}`;

const SEL = {
  gold: "button.btn:not(.sec):not(.danger):not(.ghost), nav .step.active .n",
  silver: "button.icon",
  frame: ".sumcard",
  coins: ".sum-art",
  spade: ".logo-spade",
};
const TEXT = ".sumcard .big, .card h2, dialog h2, .title-xl, input.goldfield, .selwrap > select, nav .step .n";
const PAD = 2;

let G = null;                // Renderer und Szenen
let parts = [], texts = [];
const pool = new Map();      // Canvas-Elemente weiterverwenden: spart Speicher auf iOS und vermeidet Flackern
let quality = 1, slow = 0, lastDraw = 0;


function makeCanvas(el, kind, size) {
  const key = kind + "|" + size, free = pool.get(key) || [];
  pool.set(key, free);
  let cv = free.find(c => !c.isConnected);
  if (!cv) { cv = document.createElement("canvas"); cv.className = "chromecv"; cv.setAttribute("aria-hidden", "true"); cv._ctx = cv.getContext("2d"); free.push(cv); }
  return cv;
}

function measure(p) {
  const w = p.w = p.el.clientWidth, h = p.h = p.el.clientHeight, r = getComputedStyle(p.el).borderTopLeftRadius;
  p.radius = parseFloat(r) * (r.endsWith("%") ? Math.min(w, h) / 100 : 1) || 0;
  p.bead = p.kind === "frame" ? 4 : Math.min(w, h) < 40 ? 2 : Math.min(w, h) < 50 ? 2.5 : 3;
  return p;
}

/** Neue Metallteile in der Seite suchen und mit einem Canvas versehen */
export function mountChrome() {
  if (!G) return;
  parts = parts.filter(p => p.el.isConnected && p.cv.parentNode === p.el);
  const have = new Set(parts.map(p => p.el));
  for (const kind in SEL) document.querySelectorAll(SEL[kind]).forEach(el => {
    if (have.has(el)) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;                        // z. B. Dialog noch nicht offen
    const cv = makeCanvas(el, kind, w + "x" + h);
    if (kind === "coins" || kind === "spade") el.textContent = "";
    if (kind === "gold" || kind === "silver") {
      // Beschriftung in eine eigene Ebene über dem Metall. Ein Canvas mit negativem z-index wäre kürzer, aber heikel in Safari
      const lbl = document.createElement("span"); lbl.className = "chromelbl"; lbl.append(...el.childNodes); el.append(lbl);
    }
    el.prepend(cv);
    parts.push(measure({ el, cv, kind }));
  });
  texts = [...document.querySelectorAll(TEXT)];
  draw(tilt);
}

function visible(r) { return r.bottom > -20 && r.top < innerHeight + 20 && r.right > 0 && r.left < innerWidth && r.width > 0; }

function draw(t) {
  if (!G) return;
  const { renderer, quad, cam, mat, objs } = G, s = Math.min(window.devicePixelRatio || 1, 3) * (t.rest ? 1 : quality), H = innerHeight, W = innerWidth;
  // 1. erst alles messen ...
  const list = [];
  for (const p of parts) {
    if (!p.el.isConnected) continue;
    const r = p.el.getBoundingClientRect();
    if (!visible(r)) continue;
    // Größe geändert (Drehen des Geräts)
    if (p.el.clientWidth && (p.el.clientWidth !== p.w || p.el.clientHeight !== p.h)) measure(p);
    list.push({ p, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, px: ((r.left + r.right) / W - 1), py: ((r.top + r.bottom) / H - 1), w: Math.round(p.w * s), h: Math.round(p.h * s) });
  }
  const tl = [];
  for (const el of texts) { const r = el.getBoundingClientRect(); if (visible(r)) tl.push({ el, py: (r.top + r.bottom) / H - 1 }); }
  // 2. ... dann zeichnen: Teile regalweise in den Atlas packen
  list.sort((a, b) => b.h - a.h);
  let x = 0, y = 0, row = 0; const AW = Math.max(1024, ...list.map(i => i.w + PAD));
  for (const i of list) {
    if (x + i.w > AW) { x = 0; y += row + PAD; row = 0; }
    i.x = x; i.y = y; x += i.w + PAD; row = Math.max(row, i.h);
  }
  const AH = y + row;
  if (list.length) {
    if (AW > G.w || AH > G.h) { G.w = Math.max(G.w, AW); G.h = Math.max(G.h, Math.ceil(AH / 128) * 128); renderer.setSize(G.w, G.h, false); }
    renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
    const u = mat.uniforms;
    for (const i of list) {
      const { p } = i, vy = G.h - i.y - i.h;
      renderer.setViewport(i.x, vy, i.w, i.h); renderer.setScissor(i.x, vy, i.w, i.h);
      const o = objs[p.kind];
      if (o) {
        o.scene.environmentRotation.set(o.rx - t.y * 0.75, o.ry - t.x * 1.15, 0);
        if (o.group) o.group.rotation.set(o.gx + t.y * 0.16, o.gy + t.x * 0.42, 0);
        o.cam.aspect = i.w / i.h; o.cam.updateProjectionMatrix();
        renderer.render(o.scene, o.cam);
      } else {
        u.uSize.value.set(p.w, p.h); u.uRadius.value = p.radius; u.uBead.value = p.bead; u.uScale.value = s;
        u.uSilver.value = p.kind === "silver" ? 1 : 0; u.uHollow.value = p.kind === "frame" ? 1 : 0;
        u.uTilt.value.set(t.x, t.y); u.uPos.value.set(i.px, i.py); u.uCenter.value.set(i.cx, -i.cy);
        mat.uniformsNeedUpdate = true;
        renderer.render(quad, cam);
      }
    }
    for (const i of list) {
      const { cv } = i.p, c = cv._ctx;
      if (cv.width !== i.w || cv.height !== i.h) { cv.width = i.w; cv.height = i.h; } else c.clearRect(0, 0, i.w, i.h);
      c.drawImage(renderer.domElement, i.x, i.y, i.w, i.h, 0, 0, i.w, i.h);
    }
  }
  // 3. Goldschrift und feine Ränder laufen über CSS. Die Werte stehen direkt am Element statt an der ganzen Seite,
  //    sonst müsste der Browser bei jedem Bild alle Stile neu berechnen.
  for (const { el, py } of tl) {
    el.style.setProperty("--sx", t.x.toFixed(3));
    el.style.setProperty("--sy", (t.y + py * 0.5).toFixed(3));
  }
}

// Ist das Gerät zu langsam für volle Schärfe, wird während der Bewegung etwas gröber gezeichnet, das Standbild danach wieder scharf
function animate(t) {
  const now = performance.now(), gap = now - lastDraw; lastDraw = now;
  if (gap < 100) { slow = slow * 0.9 + gap * 0.1; if (slow > 45 && quality > 0.5) { quality -= 0.25; slow = 20; } }
  draw(t);
}

export function initChrome() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1); renderer.autoClear = false;
  setupRenderer(renderer, 1.0);
  const env = studioEnv(renderer);
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uSize: { value: new THREE.Vector2() }, uRadius: { value: 0 }, uBead: { value: 4 }, uSilver: { value: 0 }, uHollow: { value: 0 }, uScale: { value: 1 },
      uTilt: { value: new THREE.Vector2() }, uPos: { value: new THREE.Vector2() }, uCenter: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: FRAG,
  });
  const quad = new THREE.Scene(), plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); plane.frustumCulled = false; quad.add(plane);
  G = { renderer, quad, mat, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), objs: { coins: coinScene(env), spade: spadeScene(env) }, w: 0, h: 0 };
  document.documentElement.classList.add("chromelive");
  renderer.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); });
  renderer.domElement.addEventListener("webglcontextrestored", () => refresh());
  onTilt(animate);
  document.addEventListener("scroll", refresh, { capture: true, passive: true });
  addEventListener("resize", () => requestAnimationFrame(mountChrome), { passive: true }); // nach dem Drehen sind andere Teile sichtbar
  // Antippen gibt dem Licht einen kleinen Schubs
  document.addEventListener("pointerdown", e => { if (e.target.closest("button")) nudge(1.4, 0); }, { passive: true });
  mountChrome();
}
