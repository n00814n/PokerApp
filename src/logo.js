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
  new ResizeObserver(resize).observe(el);
  resize();

  // Neigen des Geräts (iOS fragt nach Erlaubnis, deshalb erst nach einem Tipp auf den Titel)
  let tiltX = 0, tiltY = 0, tx = 0, ty = 0, tiltOn = false;
  const onOrient = e => {
    if (e.gamma == null) return;
    const cl = v => Math.max(-1, Math.min(1, v));
    ty = cl(e.gamma / 35); tx = cl((e.beta - 50) / 35);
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

  const t0 = performance.now();
  function frame(now) {
    const t = reduced ? 0 : (now - t0) / 1000;
    tiltX += (tx - tiltX) * 0.08; tiltY += (ty - tiltY) * 0.08;
    group.rotation.y = Math.sin(t * 0.55) * 0.13 + tiltY * 0.35;
    group.rotation.x = Math.sin(t * 0.37) * 0.06 - tiltX * 0.22;
    // die Lichtumgebung dreht sich langsam: Glanzlichter wandern über die Buchstaben
    scene.environmentRotation.set(0.25 + tiltX * 0.5, t * 0.45 + tiltY * 1.4, 0);
    if (cw) bloom.render(scene, cam);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
