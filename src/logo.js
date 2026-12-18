// 3D-Goldtitel „Poker-Kasse“: echte Goldschrift (Cinzel) mit Prägekante, spiegelt die Casino-Lichtumgebung.
// Bewegt sich leicht, die Spiegelungen wandern; nach einem Tipp auf den Titel reagiert er auf das Neigen des Geräts.
import * as THREE from "three";
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { casinoEnv, setupRenderer, goldMaterial, Bloom } from "./gfx.js";
import fontJson from "./cinzel-title.json";

export function initLogo(el, reduced) {
  if (!el) return;
  const text = el.textContent.trim();
  const font = new FontLoader().parse(fontJson);
  const geo = new TextGeometry(text, { font, size: 1, depth: 0.22, curveSegments: 10,
    bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.035, bevelSegments: 5 });
  geo.computeBoundingBox(); geo.center();
  const bb = geo.boundingBox, tw = bb.max.x - bb.min.x, th = bb.max.y - bb.min.y;

  const canvas = document.createElement("canvas");
  canvas.className = "logo3d";
  canvas.setAttribute("aria-hidden", "true");
  el.classList.add("logo3d-on");
  el.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  setupRenderer(renderer, 1.0);
  const scene = new THREE.Scene();
  scene.environment = casinoEnv(renderer);
  scene.environmentIntensity = 0.95;
  scene.add(new THREE.HemisphereLight(0xfff0d0, 0x201008, 0.35));
  const key = new THREE.DirectionalLight(0xfff3dc, 1.6); key.position.set(-3, 4, 6); scene.add(key);
  const mesh = new THREE.Mesh(geo, goldMaterial(0.16));
  const group = new THREE.Group(); group.add(mesh); scene.add(group);
  const cam = new THREE.PerspectiveCamera(18, 1, 0.1, 200);
  const bloom = new Bloom(renderer, { threshold: 1.25, strength: 0.45, levels: 4 });

  // Größe des Canvas = Größe der Schrift plus Rand für Bewegung und Glanz
  let cw = 0, ch = 0;
  const PADX = 16, PADY = 14;
  function resize() {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    cw = w + PADX * 2; ch = h + PADY * 2;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    renderer.setPixelRatio(dpr); renderer.setSize(cw, ch, false);
    canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
    canvas.style.left = -PADX + "px"; canvas.style.top = -PADY + "px";
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
    bloom.setSize(buf.x, buf.y);
    cam.aspect = cw / ch;
    // Abstand so wählen, dass die Schrift genau die Breite des HTML-Titels hat
    const halfW = (tw / 2) * (cw / w) / 0.97;
    const dist = halfW / (Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect);
    cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    // vertikal: Schrift an die Grundlinie des HTML-Titels setzen (grob mittig, Cinzel hat hohe Versalien)
    mesh.position.y = -th * 0.02;
  }
  let onResize = () => {}, onTilt = () => {};
  new ResizeObserver(() => { resize(); onResize(); }).observe(el);
  resize();

  // Neigen des Geräts (iOS fragt nach Erlaubnis, deshalb erst nach einem Tipp auf den Titel)
  let tiltX = 0, tiltY = 0, tx = 0, ty = 0, tiltOn = false;
  const onOrient = e => {
    if (e.gamma == null) return;
    const cl = v => Math.max(-1, Math.min(1, v));
    const nx = cl((e.beta - 50) / 35), ny = cl(e.gamma / 35);
    if (Math.abs(nx - tx) + Math.abs(ny - ty) < 0.02) return; // kleine Zitterbewegungen ignorieren
    tx = nx; ty = ny; lastInput = performance.now(); onTilt();
  };
  const enableTilt = () => {
    if (tiltOn) return;
    const go = () => { tiltOn = true; addEventListener("deviceorientation", onOrient); };
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") D.requestPermission().then(s => { if (s === "granted") go(); }).catch(() => {});
    else if (D) go();
  };
  el.addEventListener("click", enableTilt);
  // auf Geräten ohne Erlaubnisabfrage (Android) gleich aktivieren
  if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== "function") enableTilt();

  // Sparsam animieren: nur in kurzen Glanz-Phasen und mit höchstens 30 Bildern pro Sekunde.
  // Dazwischen steht der Titel still und kostet keinen Akku. Bei „Bewegung reduzieren“ gibt es nur ein ruhiges Standbild.
  const FRAME_MS = 1000 / 30, BURST_MS = 3500, PAUSE_MS = 15000, IDLE_MS = 120000;
  let clock = 0, last = 0, lastDraw = 0, until = 0, raf = 0, lastInput = performance.now();
  const draw = () => {
    group.rotation.y = Math.sin(clock * 0.55) * 0.13 + tiltY * 0.35;
    group.rotation.x = Math.sin(clock * 0.37) * 0.06 - tiltX * 0.22;
    // die Lichtumgebung dreht sich: Glanzlichter wandern über die Buchstaben
    scene.environmentRotation.set(0.25 + tiltX * 0.5, clock * 0.45 + tiltY * 1.4, 0);
    if (cw) bloom.render(scene, cam);
  };
  function frame(now) {
    raf = 0;
    const settling = Math.abs(tx - tiltX) + Math.abs(ty - tiltY) > 0.002;
    if (now >= until && !settling) { last = 0; schedule(); return; }
    raf = requestAnimationFrame(frame);
    if (now - lastDraw < FRAME_MS - 2) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now; lastDraw = now;
    if (now < until) clock += dt;
    const k = 1 - Math.pow(0.92, dt * 60);
    tiltX += (tx - tiltX) * k; tiltY += (ty - tiltY) * k;
    draw();
  }
  function play(ms) {
    if (reduced) { draw(); return; }
    until = Math.max(until, performance.now() + ms);
    if (!raf) raf = requestAnimationFrame(frame);
  }
  // nächste Glanz-Phase planen, aber nur, solange jemand die App benutzt
  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    if (reduced || document.hidden) return;
    if (performance.now() - lastInput > IDLE_MS) return;
    timer = setTimeout(() => play(BURST_MS), PAUSE_MS);
  }
  const wake = () => { const idle = performance.now() - lastInput > IDLE_MS; lastInput = performance.now(); if (idle) play(BURST_MS); else if (!raf) schedule(); };
  addEventListener("pointerdown", wake, { passive: true });
  addEventListener("keydown", wake);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(timer); else play(BURST_MS); });
  el.addEventListener("click", () => play(BURST_MS));
  onTilt = () => { if (!reduced) play(600); };
  onResize = () => draw();
  draw();
  play(BURST_MS);
}
