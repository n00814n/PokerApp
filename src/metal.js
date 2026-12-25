// 3D-Szenen aus Metall:
//  - goldenes Pik über dem Titel und goldener Münzstapel für die Startkapital-Karte (gezeichnet von chrome.js, spiegeln beim Neigen)
//  - schwarze Chipstapel als Zierde oben rechts (einmal gerendert, danach ein festes Bild)
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { GOLD_RICH, casinoEnv, setupRenderer } from "./gfx.js";
import { chipMaterials, chipGeo, H } from "./chips.js";

const SPADE = "M12 2.5C9.6 6 4 9.3 4 13.3a4.2 4.2 0 0 0 7 3.1c-.2 1.9-.9 3.3-2.3 4.6h6.6c-1.4-1.3-2.1-2.7-2.3-4.6a4.2 4.2 0 0 0 7-3.1c0-4-5.6-7.3-8-10.8Z";

function snapshot(renderer, scene, cam, w, h) {
  renderer.setSize(w, h, false);
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL("image/png");
}

const goldMat = r => new THREE.MeshStandardMaterial({ color: GOLD_RICH, metalness: 1, roughness: r });

/* Ebene Vorderseiten spiegeln nur einen einzigen Punkt und wirken stumpf. Wir biegen dort nur die Normalen wie bei
   einem Kissen: die Form bleibt, aber Horizont und Lichtleisten laufen als harte Kanten über die Fläche. */
export function cushion(geo, kx, ky) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox, hx = (bb.max.x - bb.min.x) / 2, hy = (bb.max.y - bb.min.y) / 2;
  const cx = (bb.max.x + bb.min.x) / 2, cy = (bb.max.y + bb.min.y) / 2;
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) < 0.999) continue;
    v.set((p.getX(i) - cx) / hx * kx, (p.getY(i) - cy) / hy * ky, 1).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}

export function spadeScene(env) {
  const scene = new THREE.Scene();
  scene.environment = env;
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${SPADE}"/></svg>`);
  const shapes = data.paths.flatMap(p => p.toShapes(true));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1.2, bevelEnabled: true, bevelThickness: 1.6, bevelSize: 1.1, bevelSegments: 10, curveSegments: 32 });
  geo.scale(1, -1, 1); geo.computeBoundingBox(); geo.center(); geo.computeVertexNormals();
  cushion(geo, 0.45, 0.55);
  const group = new THREE.Group(); group.add(new THREE.Mesh(geo, goldMat(0.05))); scene.add(group);
  const cam = new THREE.PerspectiveCamera(22, 1, 1, 200); cam.position.set(0, 0, 66); cam.lookAt(0, 0, 0);
  return { scene, cam, group, gx: -0.1, gy: 0.25, rx: 0.3, ry: 0 };
}

/* Goldmünzen: Rand mit Riffeln, Fläche mit Ring und Pik (als Relief über eine Höhenkarte) */
function coinMaps() {
  const S = 256, face = document.createElement("canvas"); face.width = face.height = S;
  const x = face.getContext("2d");
  x.fillStyle = "#808080"; x.fillRect(0, 0, S, S);
  x.translate(S / 2, S / 2);
  x.strokeStyle = "#fff"; x.lineWidth = 10; x.beginPath(); x.arc(0, 0, S * 0.45, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = "#c8c8c8"; x.lineWidth = 4; x.setLineDash([9, 7]); x.beginPath(); x.arc(0, 0, S * 0.34, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
  x.save(); x.rotate(-Math.PI / 2); x.scale(4.2, 4.2); x.translate(-12, -12);
  x.fillStyle = "#ffffff"; x.fill(new Path2D(SPADE)); x.restore();
  const side = document.createElement("canvas"); side.width = 1024; side.height = 32;
  const y = side.getContext("2d");
  y.fillStyle = "#fff"; y.fillRect(0, 0, 1024, 32);
  // glatte Kante oben und unten, dazwischen weiche Riffeln
  for (let i = 0; i < 1024; i += 16) {
    const g = y.createLinearGradient(i, 0, i + 16, 0);
    g.addColorStop(0, "#444"); g.addColorStop(.5, "#fff"); g.addColorStop(1, "#444");
    y.fillStyle = g; y.fillRect(i, 7, 16, 18);
  }
  const t = c => { const tx = new THREE.CanvasTexture(c); tx.anisotropy = 8; return tx; };
  return { face: t(face), side: t(side) };
}

function shadowPlane(w, d, alpha) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`); g.addColorStop(.55, `rgba(0,0,0,${alpha * .5})`); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.003;
  return m;
}

export function coinScene(env) {
  const scene = new THREE.Scene();
  scene.environment = env;
  const maps = coinMaps();
  const side = goldMat(0.14); side.bumpMap = maps.side; side.bumpScale = 1.0;
  const top = goldMat(0.07); top.bumpMap = maps.face; top.bumpScale = 2.2;
  const mats = [side, top, top];
  const T = 0.17, geo = new THREE.CylinderGeometry(1, 1, T, 96, 1);
  const stack = (x, z, n, rnd) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mats);
      m.position.set(x + (Math.sin(i * 7.1 + rnd) * 0.035), T / 2 + i * T, z + Math.cos(i * 5.3 + rnd) * 0.035);
      m.rotation.y = i * 0.7 + rnd; scene.add(m);
    }
  };
  scene.add(shadowPlane(9, 4.2, 0.7));
  stack(-2.3, 0.4, 3, 1); stack(0.2, -0.5, 6, 2); stack(2.2, -0.2, 13, 3);
  // angelehnte Münze vorne, Pik zur Kamera
  const lean = new THREE.Mesh(geo, mats);
  lean.position.set(-0.6, 0.98, 1.25); lean.rotation.set(Math.PI / 2 - 0.32, 0, 0.2); lean.rotateY(Math.PI / 2);
  scene.add(lean);
  const cam = new THREE.PerspectiveCamera(24, 1.5, 0.1, 100);
  cam.position.set(0, 3.6, 11.5); cam.lookAt(0, 1.05, 0);
  return { scene, cam, rx: 0.25, ry: -0.35 };
}

function chipStacks(renderer, w, h) {
  const scene = new THREE.Scene();
  scene.environment = casinoEnv(renderer);
  scene.environmentIntensity = 0.95;
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x0b3a24, 0.5));
  const key = new THREE.DirectionalLight(0xfff1d0, 2.0); key.position.set(-4, 9, 6); scene.add(key);
  const black = chipMaterials("#17191b", ""), red = chipMaterials("#7a1f2b", "");
  const stack = (x, z, n, mats, rnd) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(chipGeo, mats);
      m.position.set(x + Math.sin(i * 7.1 + rnd) * 0.04, H / 2 + i * H, z + Math.cos(i * 5.3 + rnd) * 0.04);
      m.rotation.y = i * 0.9 + rnd; scene.add(m);
    }
  };
  scene.add(shadowPlane(7, 4, 0.6));
  stack(0.9, -0.6, 11, black, 1); stack(-1.2, 0.5, 7, black, 2); stack(1.4, 1.5, 4, red, 3);
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 100);
  cam.position.set(0, 4.5, 10); cam.lookAt(0, 0.9, 0);
  return snapshot(renderer, scene, cam, w, h);
}

export function chipStacksImage(dpr) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  setupRenderer(renderer, 1.0);
  try { return chipStacks(renderer, Math.round(170 * dpr), Math.round(146 * dpr)); }
  finally { renderer.dispose(); renderer.forceContextLoss(); }
}
