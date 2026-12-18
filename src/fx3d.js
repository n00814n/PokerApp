// 3D-Effekte für die Poker-Kasse: echte 3D-Chipstapel beim Zählen und ein Chip-Regen mit Physik.
// Wird mit esbuild zu fx3d.js gebündelt (npm run build). Fällt die Datei weg oder fehlt WebGL,
// zeigt die App weiter die bisherigen SVG-Chips.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as CANNON from "cannon-es";

const R = 1;             // Chip-Radius (Welteinheiten)
const H = 0.17;          // Chip-Höhe
const MAXV = 20;         // so viele Chips zeigt ein Stapel höchstens
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DPR = () => Math.min(window.devicePixelRatio || 1, 3);

/* ---------- Chip-Texturen (wie das bisherige SVG-Design) ---------- */
function isLight(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
}
function faceCanvas(color, label) {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"), k = S / 100;
  x.scale(k, k); x.translate(50, 50);
  const light = isLight(color), insert = light ? "#1f5fbf" : "#fbf8ef";
  x.fillStyle = color; x.beginPath(); x.arc(0, 0, 50, 0, Math.PI * 2); x.fill();
  // Randeinlagen
  x.fillStyle = insert;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 2, w = 0.13;
    x.beginPath(); x.arc(0, 0, 50, a - w, a + w); x.arc(0, 0, 37, a + w * 1.05, a - w * 1.05, true); x.closePath(); x.fill();
  }
  x.strokeStyle = "rgba(0,0,0,.28)"; x.lineWidth = 1;
  x.beginPath(); x.arc(0, 0, 37, 0, Math.PI * 2); x.stroke();
  // Strichkranz
  x.fillStyle = insert; x.globalAlpha = .85;
  for (let i = 0; i < 24; i++) { x.save(); x.rotate(i * Math.PI / 12); x.fillRect(-1, -34.5, 2, 4); x.restore(); }
  x.globalAlpha = 1;
  // Inlay
  const g = x.createRadialGradient(-4, -5, 2, 0, 0, 28);
  g.addColorStop(0, "#fffdf5"); g.addColorStop(1, "#e6dcc2");
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 27, 0, Math.PI * 2); x.fill();
  x.strokeStyle = color; x.lineWidth = 2.5; x.stroke();
  const fs = label.length > 3 ? 15 : label.length > 2 ? 18 : 23;
  x.fillStyle = light ? "#1a140b" : color;
  x.font = `800 ${fs}px Inter, -apple-system, "Helvetica Neue", sans-serif`;
  x.textAlign = "center"; x.textBaseline = "middle";
  x.rotate(-Math.PI / 2); // so steht die Schrift aufrecht, wenn man von vorne auf den Chip schaut
  x.fillText(label, 0, 1);
  return c;
}
function sideCanvas(color) {
  const W = 512, Hh = 32, c = document.createElement("canvas"); c.width = W; c.height = Hh;
  const x = c.getContext("2d"), insert = isLight(color) ? "#1f5fbf" : "#fbf8ef";
  x.fillStyle = color; x.fillRect(0, 0, W, Hh);
  x.fillStyle = insert;
  const w = W * 0.30 / (Math.PI * 2); // etwa so breit wie die Einlagen oben
  for (let i = 0; i < 6; i++) x.fillRect(((i + 0.25) / 6) * W - w / 2, 0, w, Hh);
  const sh = x.createLinearGradient(0, 0, 0, Hh);
  sh.addColorStop(0, "rgba(0,0,0,.25)"); sh.addColorStop(.18, "rgba(0,0,0,0)"); sh.addColorStop(.82, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.3)");
  x.fillStyle = sh; x.fillRect(0, 0, W, Hh);
  return c;
}
const matCache = new Map();
function chipMaterials(color, label) {
  const key = color + "|" + label;
  let m = matCache.get(key);
  if (m) return m;
  const tex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const face = tex(faceCanvas(color, label)), side = tex(sideCanvas(color));
  const base = { roughness: 0.42, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.22 };
  m = [new THREE.MeshPhysicalMaterial({ ...base, map: side, roughness: 0.55 }),
       new THREE.MeshPhysicalMaterial({ ...base, map: face }),
       new THREE.MeshPhysicalMaterial({ ...base, map: face })];
  matCache.set(key, m);
  return m;
}
const ghostCache = new Map();
function ghostMaterials(color, label) {
  const key = color + "|" + label;
  let m = ghostCache.get(key);
  if (!m) {
    m = chipMaterials(color, label).map(x => { const c = x.clone(); c.transparent = true; c.opacity = 0.4; c.depthWrite = false; return c; });
    ghostCache.set(key, m);
  }
  return m;
}
const chipGeo = new THREE.CylinderGeometry(R, R, H, 72, 1);
// leicht abgerundeter Eindruck: Kante etwas dunkler über die Seitentextur, reicht optisch

function addEnv(renderer, scene, intensity) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = intensity;
  pm.dispose();
}
function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x0b3a24, 0.9));
  const key = new THREE.DirectionalLight(0xfff1d0, 2.4);
  key.position.set(-4, 9, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xd4af37, 1.1);
  rim.position.set(5, 3, -6); scene.add(rim);
  return key;
}

/* ---------- Chipstapel: ein gemeinsamer Renderer zeichnet in viele kleine Canvas ---------- */
let SR; // Stapel-Renderer
function initStacks() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  addEnv(renderer, scene, 0.55);
  addLights(scene);
  // weicher Schatten unter dem Stapel
  const sc = document.createElement("canvas"); sc.width = sc.height = 128;
  const sx = sc.getContext("2d"), sg = sx.createRadialGradient(64, 64, 10, 64, 64, 64);
  sg.addColorStop(0, "rgba(0,0,0,.6)"); sg.addColorStop(.6, "rgba(0,0,0,.3)"); sg.addColorStop(1, "rgba(0,0,0,0)");
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
  // Platzhalter, wenn der Stapel leer ist: ein durchsichtiger Chip der Sorte
  const ghost = new THREE.Mesh(chipGeo, chipMaterials("#ffffff", "")); ghost.position.y = H / 2; scene.add(ghost);
  const pool = [];
  for (let i = 0; i < MAXV + 8; i++) { const m = new THREE.Mesh(chipGeo, chipMaterials("#ffffff", "")); m.visible = false; scene.add(m); pool.push(m); }
  const camStack = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const camSingle = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  SR = { renderer, scene, pool, shadow, ghost, camStack, camSingle, w: 0, h: 0, items: new Map(), loop: false };
}
// fester Versatz je Chip im Stapel, damit er nicht wie gedruckt aussieht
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
  const { renderer, scene, pool, shadow, ghost } = SR;
  const cv = it.canvas, w = cv.width, h = cv.height;
  if (!w || !h) return false;
  if (SR.w < w || SR.h < h) { SR.w = Math.max(SR.w, w); SR.h = Math.max(SR.h, h); renderer.setSize(SR.w, SR.h, false); }
  const mats = chipMaterials(it.color, it.label);
  let busy = false, used = 0;
  const single = it.mode === "single";
  const place = (m, y, rx, rz, s, i) => {
    m.material = mats; m.visible = true;
    m.position.set(single ? 0 : (jit(i) - 0.5) * 0.09, y, single ? 0 : (jit(i + 7) - 0.5) * 0.09);
    m.rotation.set(rx, single ? it.spin : (jit(i + 3) - 0.5) * 1.2, rz);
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
  shadow.visible = !single;
  const cam = single ? SR.camSingle : SR.camStack;
  cam.aspect = w / h;
  if (single) { cam.position.set(0, 4.6, 2.6); cam.lookAt(0, 0.05, 0); }
  else { cam.position.set(0, 6.2, 9.0); cam.lookAt(0, 1.45, 0); }
  cam.updateProjectionMatrix();
  // WebGL zählt von unten, das Canvas von oben
  renderer.setViewport(0, SR.h - h, w, h); renderer.setScissor(0, SR.h - h, w, h);
  renderer.clear();
  renderer.render(scene, cam);
  const ctx = it.ctx;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0, w, h, 0, 0, w, h);
  return busy;
}
function tick() {
  const now = performance.now();
  let busy = false;
  for (const [k, it] of SR.items) {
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
    const it = { canvas: cv, ctx: reuse ? old.ctx : cv.getContext("2d"), color, label, mode, anims: [], target: Math.min(n, MAXV), spin: 0, flip: 0, flipDir: 1 };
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

/* ---------- Chip-Regen mit Physik ---------- */
let raining = null;
function rain(chips) {
  if (reduced || !chips || !chips.length) return;
  if (raining) raining.stop();
  const cssW = innerWidth, cssH = innerHeight;
  const canvas = document.createElement("canvas");
  canvas.className = "rain3d";
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(cssW, cssH);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  addEnv(renderer, scene, 0.6);
  const key = addLights(scene);

  // Kamera so, dass ein Chip etwa 64 Pixel breit ist, egal wie groß der Bildschirm ist
  const aspect = cssW / cssH, fov = 38;
  const worldW = Math.max(10, cssW / 32);
  const halfW = worldW / 2;
  const dist = halfW / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, dist * 4);
  const tilt = THREE.MathUtils.degToRad(28);
  const halfH = halfW / aspect;
  // der Boden liegt am unteren Bildrand
  const look = new THREE.Vector3(0, halfH * 0.72, 0);
  camera.position.set(0, look.y + Math.sin(tilt) * dist, Math.cos(tilt) * dist);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  // Wände aus der Sicht der Kamera bestimmen
  const ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const onFloor = (nx, ny) => { ray.setFromCamera(new THREE.Vector2(nx, ny), camera); return ray.ray.intersectPlane(floorPlane, hit) ? hit.clone() : null; };
  const front = onFloor(0, -0.92) || new THREE.Vector3(0, 0, 2);
  const frontSide = onFloor(0.96, -0.92) || new THREE.Vector3(halfW, 0, 2);
  const zFront = front.z - 1.5, zBack = zFront - Math.max(5, halfW * 0.6), xWall = Math.abs(frontSide.x) * 0.98;
  // Startpunkt knapp über dem oberen Bildrand
  const zMid = (zFront + zBack) / 2, pv = new THREE.Vector3();
  let topY = 2;
  while (topY < 400 && pv.set(0, topY, zMid).project(camera).y < 1.15) topY += 0.5;

  key.castShadow = true;
  key.position.set(-halfW * 0.15, topY + 10, zMid + 4);
  key.target.position.set(0, 0, (zFront + zBack) / 2); scene.add(key.target);
  const sc = key.shadow.camera; const ext = Math.max(xWall, 8) + 2;
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 0.5; sc.far = topY * 4 + 40;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.radius = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(xWall * 4, 60), new THREE.ShadowMaterial({ opacity: 0.32 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = (zFront + zBack) / 2; floor.receiveShadow = true; scene.add(floor);

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 8;
  const chipMat = new CANNON.Material("chip"), floorMat = new CANNON.Material("floor");
  world.addContactMaterial(new CANNON.ContactMaterial(chipMat, floorMat, { friction: 0.35, restitution: 0.32 }));
  world.addContactMaterial(new CANNON.ContactMaterial(chipMat, chipMat, { friction: 0.25, restitution: 0.25 }));
  const statics = [];
  const addPlane = (pos, axis, angle) => {
    const b = new CANNON.Body({ mass: 0, material: floorMat, shape: new CANNON.Plane() });
    b.position.set(pos.x, pos.y, pos.z); b.quaternion.setFromAxisAngle(axis, angle);
    world.addBody(b); statics.push(b);
  };
  const X = new CANNON.Vec3(1, 0, 0), Y = new CANNON.Vec3(0, 1, 0);
  addPlane({ x: 0, y: 0, z: 0 }, X, -Math.PI / 2);                   // Boden
  addPlane({ x: 0, y: 0, z: zFront }, Y, Math.PI);                     // vorne
  addPlane({ x: 0, y: 0, z: zBack }, Y, 0);                            // hinten
  addPlane({ x: -xWall, y: 0, z: 0 }, Y, Math.PI / 2);                 // links
  addPlane({ x: xWall, y: 0, z: 0 }, Y, -Math.PI / 2);                 // rechts

  const shape = new CANNON.Cylinder(R, R, H, 12);
  const count = Math.round(Math.min(72, Math.max(30, cssW * cssH / 11000)));
  const bodies = [];
  const spawnTime = 1600;
  const t0 = performance.now();
  for (let i = 0; i < count; i++) {
    const ch = chips[i % chips.length];
    const mesh = new THREE.Mesh(chipGeo, chipMaterials(ch.color, ch.label));
    mesh.castShadow = true; mesh.visible = false; scene.add(mesh);
    const body = new CANNON.Body({ mass: 1, material: chipMat, shape, linearDamping: 0.05, angularDamping: 0.08, sleepSpeedLimit: 0.4 });
    body.position.set((Math.random() * 2 - 1) * (xWall - R), topY + R + Math.random() * 4, zBack + R + Math.random() * (zFront - zBack - 2 * R));
    body.quaternion.setFromEuler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    body.velocity.set((Math.random() - .5) * 4, -6 - Math.random() * 8, (Math.random() - .5) * 2);
    body.angularVelocity.set((Math.random() - .5) * 18, (Math.random() - .5) * 10, (Math.random() - .5) * 18);
    bodies.push({ body, mesh, at: t0 + (i / count) * spawnTime, added: false });
  }

  let last = t0, frame = 0, stopped = false, dropped = false;
  const dropAt = 5200, fadeAt = 6000, end = 7000;
  const stop = () => {
    if (stopped) return; stopped = true; cancelAnimationFrame(frame);
    renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    floor.geometry.dispose(); floor.material.dispose(); scene.environment && scene.environment.dispose();
    canvas.remove(); if (raining && raining.stop === stop) raining = null;
  };
  const loop = now => {
    const el = now - t0; window.__rainT = el;
    for (const b of bodies) if (!b.added && now >= b.at) { world.addBody(b.body); b.added = true; b.mesh.visible = true; }
    if (!dropped && el > dropAt) { // Boden weg: alles fällt aus dem Bild
      dropped = true; statics.forEach(s => world.removeBody(s));
      for (const b of bodies) { b.body.wakeUp(); b.body.angularVelocity.set((Math.random() - .5) * 6, 0, (Math.random() - .5) * 6); }
    }
    world.step(1 / 60, Math.min(0.05, (now - last) / 1000), 4);
    last = now;
    for (const b of bodies) { b.mesh.position.copy(b.body.position); b.mesh.quaternion.copy(b.body.quaternion); }
    renderer.render(scene, camera);
    if (el > fadeAt) canvas.style.opacity = String(Math.max(0, 1 - (el - fadeAt) / (end - fadeAt)));
    if (el > end) stop(); else frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
  raining = { stop };
}

/* ---------- Start ---------- */
function supported() {
  try { const c = document.createElement("canvas"); return !!(window.WebGL2RenderingContext && c.getContext("webgl2")); } catch (e) { return false; }
}
async function start() {
  if (!supported()) return;
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
  try { initStacks(); } catch (e) { console.warn("3D nicht verfügbar", e); return; }
  document.documentElement.classList.add("has3d");
  window.Chip3D = { mount, rain };
  mount(document);
}
start();
