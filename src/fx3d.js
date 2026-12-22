// 3D-Effekte für die Poker-Kasse. Wird mit esbuild zu fx3d.js gebündelt (npm run build).
// Fällt die Datei weg oder fehlt WebGL, zeigt die App weiter die bisherigen flachen Grafiken.
//  - 3D-Chipstapel beim Zählen, 3D-Chip im Chip-Set (mit Goldring und goldenem Strichkranz)
//  - 3D-Goldtitel „Poker-Kasse“, der sich bewegt und auf das Neigen des Geräts reagiert
//  - Chrom-Knöpfe (+ / −) als vorgerendertes 3D-Bild
//  - Chip-Regen mit Physik
// Alles mit Casino-Lichtumgebung (Spiegelungen) und Bloom (Glanzpunkte strahlen über).
import * as THREE from "three";
import { casinoEnv, setupRenderer, Bloom } from "./gfx.js";
import { chipMaterials, ghostMaterials, chipGeo, H } from "./chips.js";
import { initLogo } from "./logo.js";
import { chromeButtonImage } from "./chrome.js";
import { rain } from "./rain.js";
import { renderMetal } from "./metal.js";

const MAXV = 20;         // so viele Chips zeigt ein Stapel höchstens
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DPR = () => Math.min(window.devicePixelRatio || 1, 3);

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x0b3a24, 0.6));
  const key = new THREE.DirectionalLight(0xfff1d0, 2.2);
  key.position.set(-4, 9, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd27a, 1.0);
  rim.position.set(5, 3, -6); scene.add(rim);
}

/* ---------- Chipstapel: ein gemeinsamer Renderer zeichnet in viele kleine Canvas ---------- */
let SR;
function initStacks() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  setupRenderer(renderer, 1.0);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  scene.environment = casinoEnv(renderer);
  scene.environmentIntensity = 0.9;
  scene.environmentRotation.set(0, -0.6, 0);
  addLights(scene);
  const sc = document.createElement("canvas"); sc.width = sc.height = 128;
  const sx = sc.getContext("2d"), sg = sx.createRadialGradient(64, 64, 10, 64, 64, 64);
  sg.addColorStop(0, "rgba(0,0,0,.6)"); sg.addColorStop(.6, "rgba(0,0,0,.3)"); sg.addColorStop(1, "rgba(0,0,0,0)");
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
  const ghost = new THREE.Mesh(chipGeo, chipMaterials("#ffffff", "")); ghost.position.y = H / 2; scene.add(ghost);
  const pool = [];
  for (let i = 0; i < MAXV + 8; i++) { const m = new THREE.Mesh(chipGeo, chipMaterials("#ffffff", "")); m.visible = false; scene.add(m); pool.push(m); }
  SR = { renderer, scene, pool, shadow, ghost, cam: new THREE.PerspectiveCamera(28, 1, 0.1, 100), w: 0, h: 0, items: new Map(), loop: false, blooms: new Map() };
}
function bloomFor(w, h) {
  const k = w + "x" + h;
  let b = SR.blooms.get(k);
  if (!b) { b = new Bloom(SR.renderer, { threshold: 0.95, strength: 0.55, levels: 4 }); b.setSize(w, h); SR.blooms.set(k, b); }
  return b;
}
const jit = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
const easeOutBounce = t => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

function drawItem(it, now) {
  const { renderer, scene, pool, shadow, ghost, cam } = SR;
  const cv = it.canvas, w = cv.width, h = cv.height;
  if (!w || !h) return false;
  if (SR.w < w || SR.h < h) { SR.w = Math.max(SR.w, w); SR.h = Math.max(SR.h, h); renderer.setSize(SR.w, SR.h, false); }
  const mats = chipMaterials(it.color, it.label);
  let busy = false, used = 0;
  const single = it.mode === "single";
  const place = (m, y, rx, rz, s, i) => {
    m.material = mats; m.visible = true;
    m.position.set(single ? 0 : (jit(i) - 0.5) * 0.09, y, single ? 0 : (jit(i + 7) - 0.5) * 0.09);
    m.rotation.set(rx, single ? 0 : (jit(i + 3) - 0.5) * 1.2, rz);
    m.scale.setScalar(s);
  };
  if (single) {
    let t = 1;
    if (it.flip) { t = Math.min(1, (now - it.flip) / 650); if (t >= 1) it.flip = 0; else busy = true; }
    const e = easeOutCubic(t);
    place(pool[used++], H / 2 + Math.sin(e * Math.PI) * 0.9, (1 - e) * Math.PI * 2 * it.flipDir, 0, 1, 0);
  } else {
    // Chips 0..target-1 liegen auf dem Stapel, außer sie fallen gerade noch
    it.anims = it.anims.filter(a => now < a.t0 + a.dur);
    const falling = new Map(it.anims.filter(a => a.dir > 0).map(a => [a.i, a]));
    for (let i = 0; i < it.target; i++) {
      const a = falling.get(i);
      if (!a) { place(pool[used++], H / 2 + i * H, 0, 0, 1, i); continue; }
      busy = true;
      if (now < a.t0) continue;
      const t = (now - a.t0) / a.dur;
      place(pool[used++], H / 2 + i * H + (1 - easeOutBounce(t)) * 3.4, (1 - t) * 0.5 * a.s, (1 - t) * 0.35, 1, i);
    }
    for (const a of it.anims) if (a.dir < 0 && used < pool.length) { // wird abgehoben
      busy = true;
      const e = easeOutCubic(Math.max(0, (now - a.t0) / a.dur));
      place(pool[used++], H / 2 + a.i * H + e * 2.4, e * 1.1 * a.s, e * 0.5, 1 - e * 0.85, a.i);
    }
  }
  for (let i = used; i < pool.length; i++) pool[i].visible = false;
  ghost.visible = !single && used === 0;
  if (ghost.visible) ghost.material = ghostMaterials(it.color, it.label);
  shadow.visible = !single && used > 0;
  cam.aspect = w / h;
  if (single) { cam.position.set(0, 4.6, 2.6); cam.lookAt(0, 0.05, 0); }
  else { cam.position.set(0, 6.2, 9.0); cam.lookAt(0, 1.45, 0); }
  cam.updateProjectionMatrix();
  // WebGL zählt von unten, das Canvas von oben
  bloomFor(w, h).render(scene, cam, { x: 0, y: SR.h - h, w, h });
  const ctx = it.ctx;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0, w, h, 0, 0, w, h);
  return busy;
}
function tick() {
  const now = performance.now();
  let busy = false;
  for (const it of SR.items.values()) {
    if (!it.canvas.isConnected) continue;
    if (it.anims.length || it.flip) busy = drawItem(it, now) || busy;
  }
  if (busy) requestAnimationFrame(tick); else SR.loop = false;
}
function kick() { if (!SR.loop) { SR.loop = true; requestAnimationFrame(tick); } }

const memory = new Map(); // key -> letzte Anzahl, damit Änderungen animiert werden
function mount(root = document) {
  if (!SR) return;
  const now = performance.now();
  root.querySelectorAll(".c3d:not([data-on])").forEach(el => {
    if (!el.clientWidth || !el.clientHeight) return; // z. B. Dialog noch nicht offen
    el.dataset.on = "1";
    const key = el.dataset.key, n = +el.dataset.n || 0, mode = el.dataset.mode || "stack";
    const color = el.dataset.color, label = el.dataset.label || "";
    const old = SR.items.get(key);
    // altes Canvas weiterverwenden (spart Speicher auf iOS und vermeidet Flackern)
    const reuse = old && !old.canvas.isConnected;
    const cv = reuse ? old.canvas : document.createElement("canvas");
    el.textContent = ""; el.appendChild(cv);
    const dpr = DPR(), cw = Math.round(el.clientWidth * dpr), ch = Math.round(el.clientHeight * dpr);
    if (cv.width !== cw) cv.width = cw;
    if (cv.height !== ch) cv.height = ch;
    const it = { canvas: cv, ctx: reuse ? old.ctx : cv.getContext("2d"), color, label, mode, anims: [], target: Math.min(n, MAXV), flip: 0, flipDir: 1 };
    const prev = memory.has(key) ? memory.get(key) : null;
    memory.set(key, n);
    if (!reduced) {
      if (mode === "single") {
        if (old && old.flip) { it.flip = old.flip; it.flipDir = old.flipDir; }
        if (prev !== null && prev !== n) { it.flip = now; it.flipDir = n > prev ? 1 : -1; }
      } else {
        const target = it.target, rnd = () => (Math.random() < .5 ? -1 : 1);
        if (old) it.anims = old.anims.filter(a => a.dir < 0 || a.i < target);
        const base = old ? old.target : prev === null ? (el.dataset.intro === "0" ? target : 0) : Math.min(prev, MAXV);
        if (prev === null && !old && base === 0) // erster Auftritt: Chips fallen nacheinander auf den Stapel
          for (let i = 0; i < target; i++) it.anims.push({ i, dir: 1, t0: now + 60 + i * 34 + Math.random() * 40, dur: 560, s: rnd() });
        else if (target > base)
          for (let i = base, k = 0; i < target; i++, k++) it.anims.push({ i, dir: 1, t0: now + k * 60, dur: 560, s: rnd() });
        else
          for (let i = base - 1, k = 0; i >= target; i--, k++) it.anims.push({ i, dir: -1, t0: now + k * 50, dur: 380, s: rnd() });
      }
    }
    SR.items.set(key, it);
    drawItem(it, now);
  });
  for (const [k, it] of SR.items) if (!it.canvas.isConnected && !it.anims.length && !it.flip) SR.items.delete(k);
  kick();
}

/* ---------- Start ---------- */
function supported() {
  try { const c = document.createElement("canvas"); return !!(window.WebGL2RenderingContext && c.getContext("webgl2")); } catch (e) { return false; }
}
async function start() {
  if (!supported()) return;
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
  try { initStacks(); } catch (e) { console.warn("3D nicht verfügbar", e); return; }
  const root = document.documentElement;
  root.classList.add("has3d");
  window.Chip3D = { mount, rain: chips => { if (!reduced) rain(chips); } };
  mount(document);
  try {
    const url = chromeButtonImage(Math.round(48 * DPR()));
    root.style.setProperty("--chrome-btn", `url(${url})`);
    root.classList.add("chrome3d");
  } catch (e) { console.warn("Chrom-Knöpfe nicht verfügbar", e); }
  try { initLogo(document.querySelector(".brand"), reduced); } catch (e) { console.warn("3D-Titel nicht verfügbar", e); }
  // vorberechnetes Metall (Gold-/Silber-Knöpfe, Pik, Münzstapel, Zier-Chips) kurz nach dem Start, damit die Seite sofort steht
  setTimeout(() => {
    try {
      const m = renderMetal(DPR());
      window.METAL = m;
      root.style.setProperty("--gold-plate", `url(${m.gold})`);
      root.style.setProperty("--silver-plate", `url(${m.silver})`);
      root.classList.add("metal3d");
      window.dispatchEvent(new Event("metal-ready"));
    } catch (e) { console.warn("Metall nicht verfügbar", e); }
  }, 60);
}
start();
