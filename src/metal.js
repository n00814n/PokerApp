// Vorberechnetes Metall: einmal beim Start in 3D gerendert und als Bilder in die Seite gegeben.
//  - Gold- und Silber-Profil für Knöpfe (wird in der Breite gestreckt, die Höhe trägt die Spiegelungen)
//  - goldenes 3D-Pik über dem Titel
//  - goldener Münzstapel für die Startkapital-Karte
//  - schwarze Chipstapel als Zierde oben rechts
// Läuft nur einmal und gibt den Renderer danach wieder frei.
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { GOLD_LINEAR, casinoEnv, setupRenderer } from "./gfx.js";
import { chipMaterials, chipGeo, H } from "./chips.js";

const SPADE = "M12 2.5C9.6 6 4 9.3 4 13.3a4.2 4.2 0 0 0 7 3.1c-.2 1.9-.9 3.3-2.3 4.6h6.6c-1.4-1.3-2.1-2.7-2.3-4.6a4.2 4.2 0 0 0 7-3.1c0-4-5.6-7.3-8-10.8Z";

/* Fotostudio für Knöpfe: Deckenlicht, eine scharfe Lichtleiste vorne oben, dunkler warmer Boden mit heller Kante.
   So bekommt eine leicht gewölbte Fläche harte Hell-Dunkel-Wechsel wie echtes Metall. */
function plateEnv(renderer, tint = [1, 1, 1]) {
  const s = new THREE.Scene();
  // pure = Lichtleisten ohne Tönung, damit die Glanzlinien fast weiß bleiben
  const basic = (r, g, b, pure) => { const k = pure ? [1, 0.97, 0.9] : tint; const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.setRGB(r * k[0], g * k[1], b * k[2]); return m; };
  const room = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), basic(0.05, 0.04, 0.03)); room.material.side = THREE.BackSide; s.add(room);
  // Wand vor dem Objekt (z = 16): oben hell, Mitte mittel, unten dunkel, dazu eine scharfe Lichtleiste
  const wall = (y0, y1, c, z = 16, pure) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(80, y1 - y0), basic(...c, pure)); m.position.set(0, (y0 + y1) / 2, z); s.add(m); };
  wall(2.5, 14, [1.05, 0.98, 0.9]);
  wall(-2.5, 2.5, [0.62, 0.58, 0.54]);
  wall(-14, -2.5, [0.3, 0.27, 0.24]);
  wall(5.4, 6.6, [5, 4.8, 4.5], 15.9, true);
  // Decke und Boden
  const flat = (y, c, z0, z1, pure) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(80, z1 - z0), basic(...c, pure)); m.rotation.x = Math.PI / 2; m.position.set(0, y, (z0 + z1) / 2); s.add(m); };
  flat(14, [1.6, 1.5, 1.4], -30, 16);
  flat(-9, [0.07, 0.05, 0.03], -30, 16);
  flat(-8.95, [1.8, 1.7, 1.6], 7.5, 9.5, true);   // helle Kante unten
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.008).texture; pm.dispose();
  s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return t;
}

// gewölbtes Profil: Mitte leicht bauchig, oben und unten eine steile Fase
function plateGeometry() {
  const N = 256, geo = new THREE.PlaneGeometry(0.25, 1, 1, N), pos = geo.attributes.position;
  const ang = y => { // Neigung der Fläche (Bogenmaß) über der Höhe y in [-0.5, 0.5]
    const u = y / 0.5, a = Math.abs(u), s = Math.sign(u);
    if (a < 0.86) return 0.3 * u;
    const t = (a - 0.86) / 0.14;
    return s * (0.3 * 0.86 + (1.15 - 0.3 * 0.86) * Math.pow(t, 0.8));
  };
  // z(y) durch Aufsummieren der Steigung
  const zs = [], dy = 1 / N; let z = 0;
  for (let i = 0; i <= N; i++) { const y = -0.5 + i * dy; zs.push(z); z += -Math.tan(ang(y + dy / 2)) * dy; }
  const zmax = Math.max(...zs);
  for (let i = 0; i < pos.count; i++) { const k = Math.round((pos.getY(i) + 0.5) / dy); pos.setZ(i, (zs[k] - zmax) * 1); }
  geo.computeVertexNormals();
  return geo;
}

function snapshot(renderer, scene, cam, w, h) {
  renderer.setSize(w, h, false);
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL("image/png");
}

function plates(renderer, env, envSilver) {
  const scene = new THREE.Scene();
  scene.environment = env;
  const geo = plateGeometry();
  const gold = new THREE.MeshPhysicalMaterial({ color: GOLD_LINEAR, metalness: 1, roughness: 0.12 });
  const silver = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.86, 0.88, 0.9), metalness: 1, roughness: 0.16 });
  const mesh = new THREE.Mesh(geo, gold); scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-0.125, 0.125, 0.5, -0.5, 0.1, 10); cam.position.set(0, 0, 3); cam.lookAt(0, 0, 0);
  const out = {};
  out.gold = snapshot(renderer, scene, cam, 8, 256);
  mesh.material = silver; scene.environment = envSilver;
  out.silver = snapshot(renderer, scene, cam, 8, 256);
  geo.dispose(); gold.dispose(); silver.dispose();
  return out;
}

const goldMat = (r = 0.18) => new THREE.MeshPhysicalMaterial({ color: GOLD_LINEAR, metalness: 1, roughness: r });

function spade(renderer, env, size) {
  const scene = new THREE.Scene();
  scene.environment = env;
  const key = new THREE.DirectionalLight(0xfff1d0, 1.4); key.position.set(-3, 5, 6); scene.add(key);
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${SPADE}"/></svg>`);
  const shapes = data.paths.flatMap(p => p.toShapes(true));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1.4, bevelEnabled: true, bevelThickness: 1.1, bevelSize: 0.75, bevelSegments: 8, curveSegments: 24 });
  geo.scale(1, -1, 1); geo.computeBoundingBox(); geo.center(); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, goldMat(0.14)); mesh.rotation.set(-0.12, 0.32, 0); scene.add(mesh);
  const cam = new THREE.PerspectiveCamera(22, 1, 1, 200); cam.position.set(0, 0, 66); cam.lookAt(0, 0, 0);
  const url = snapshot(renderer, scene, cam, size, size);
  geo.dispose(); mesh.material.dispose();
  return url;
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
  const side = document.createElement("canvas"); side.width = 512; side.height = 16;
  const y = side.getContext("2d");
  for (let i = 0; i < 512; i += 4) { y.fillStyle = "#fff"; y.fillRect(i, 0, 2, 16); y.fillStyle = "#333"; y.fillRect(i + 2, 0, 2, 16); }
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

function coins(renderer, env, w, h) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentRotation.set(0.25, -0.35, 0);
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x201008, 0.4));
  const key = new THREE.DirectionalLight(0xfff0d0, 2.0); key.position.set(-4, 8, 7); scene.add(key);
  const maps = coinMaps();
  const side = goldMat(0.24); side.bumpMap = maps.side; side.bumpScale = 1.2;
  const top = goldMat(0.16); top.bumpMap = maps.face; top.bumpScale = 2.2;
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
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 100);
  cam.position.set(0, 3.6, 11.5); cam.lookAt(0, 1.05, 0);
  const url = snapshot(renderer, scene, cam, w, h);
  geo.dispose(); side.dispose(); top.dispose(); maps.face.dispose(); maps.side.dispose();
  return url;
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

export function renderMetal(dpr) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  setupRenderer(renderer, 1.0);
  try {
    // warmes Licht für Gold (sattere Töne), neutrales für Silber
    const env = plateEnv(renderer, [0.97, 0.78, 0.5]), envSilver = plateEnv(renderer);
    const p = plates(renderer, env, envSilver);
    const out = {
      gold: p.gold, silver: p.silver,
      spade: spade(renderer, env, Math.round(48 * dpr)),
      coins: coins(renderer, env, Math.round(230 * dpr), Math.round(156 * dpr)),
      chips: chipStacks(renderer, Math.round(170 * dpr), Math.round(146 * dpr)),
    };
    env.dispose(); envSilver.dispose();
    return out;
  } finally {
    renderer.dispose(); renderer.forceContextLoss();
  }
}
