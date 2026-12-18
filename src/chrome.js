// Chrom-Knopf: ein gewölbter Metallknopf mit Rand, einmal in 3D gerendert und als Bild für alle runden Knöpfe benutzt.
import * as THREE from "three";
import { chromeMaterial } from "./gfx.js";

// Fotostudio-Licht: große helle Softboxen über einem dunklen Boden, typisch für Chrom-Aufnahmen
function studioEnv(renderer) {
  const s = new THREE.Scene();
  const basic = (r, g, b) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.setRGB(r, g, b); return m; };
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), basic(0.5, 0.5, 0.52)); room.material.side = THREE.BackSide; s.add(room);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(19, 32), basic(0.015, 0.015, 0.018)); floor.rotation.x = -Math.PI / 2; floor.position.y = -3; s.add(floor);
  const panel = (w, h, pos, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(c, c, c * 1.02)); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); };
  panel(7, 5, [-3, 12, -4], 2.6);
  panel(4, 14, [-9, 6, -4], 4.5);
  panel(3, 10, [9, 5, 5], 3.0);
  panel(14, 2, [0, 3, -12], 1.4);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.015).texture; pm.dispose();
  return t;
}

export function chromeButtonImage(size) {
  // eigener kleiner Renderer, der danach wieder freigegeben wird
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  scene.environmentRotation.set(0.35, 0.6, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 0.4));
  const prof = [[0, 0.30], [0.3, 0.295], [0.55, 0.27], [0.72, 0.23], [0.79, 0.195], [0.81, 0.16], [0.84, 0.165], [0.9, 0.2], [0.95, 0.19], [0.99, 0.14], [1.0, 0.06], [1.0, -0.1]]
    .reverse().map(([x, y]) => new THREE.Vector2(x, y)); // von außen nach innen, damit die Flächen nach außen zeigen
  const geo = new THREE.LatheGeometry(prof, 96);
  const mat = chromeMaterial(0.1);
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1.02, 1.02, 1.02, -1.02, 0.1, 20);
  cam.position.set(0, 5, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL("image/png");
  geo.dispose(); mesh.material.dispose(); scene.environment.dispose();
  renderer.dispose(); renderer.forceContextLoss();
  return url;
}
