// 3D-Goldtitel „Poker-Kasse“: polierte Goldschrift (Cinzel) mit Prägekante, spiegelt das Chrom-Studio.
// Bewegung und Pausen kommen aus tilt.js: gezeichnet wird nur beim Neigen und in den kurzen Glanz-Phasen.
import * as THREE from "three";
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { setupRenderer, GOLD_RICH, Bloom } from "./gfx.js";
import { studioEnv } from "./studio.js";
import { cushion } from "./metal.js";
import { onTilt, tilt, sway } from "./tilt.js";
import fontJson from "./cinzel-title.json";

export function initLogo(el) {
  if (!el) return;
  const text = el.textContent.trim();
  const font = new FontLoader().parse(fontJson);
  const geo = new TextGeometry(text, { font, size: 1, depth: 0.22, curveSegments: 10,
    bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.035, bevelSegments: 5 });
  geo.center(); cushion(geo, 0.5, 0.5);
  const bb = geo.boundingBox, tw = bb.max.x - bb.min.x, th = bb.max.y - bb.min.y;

  const canvas = document.createElement("canvas");
  canvas.className = "logo3d";
  canvas.setAttribute("aria-hidden", "true");
  el.classList.add("logo3d-on");
  el.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  setupRenderer(renderer, 1.0);
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: GOLD_RICH, metalness: 1, roughness: 0.05 }));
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
  const draw = () => {
    if (!cw || !el.offsetParent || getComputedStyle(canvas).display === "none") return; // im iPhone-Querformat ist der 3D-Titel ausgeblendet
    group.rotation.set(-tilt.y * 0.2, tilt.x * 0.3, 0);
    // die Lichtumgebung dreht sich gegen die Schrift: Horizont und Lichtleisten wandern über die Buchstaben
    scene.environmentRotation.set(0.3 - tilt.y * 0.7, -tilt.x * 1.3, 0);
    bloom.render(scene, cam);
  };
  new ResizeObserver(() => { resize(); draw(); }).observe(el);
  resize();
  onTilt(draw);
  el.addEventListener("click", () => sway());
  draw();
}
