// Chip-Regen mit echter Physik (cannon-es): Chips fallen über den Bildschirm, stapeln sich unten und fallen dann aus dem Bild.
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { casinoEnv, setupRenderer, Bloom } from "./gfx.js";
import { chipMaterials, chipGeo, R, H } from "./chips.js";

/* ---------- Chip-Regen mit Physik ---------- */
let raining = null;
export function rain(chips) {
  if (!chips || !chips.length) return;
  if (raining) raining.stop();
  const cssW = innerWidth, cssH = innerHeight;
  const canvas = document.createElement("canvas");
  canvas.className = "rain3d";
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(cssW, cssH);
  setupRenderer(renderer, 1.0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = casinoEnv(renderer);
  scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x0b3a24, 0.6));
  const key = new THREE.DirectionalLight(0xfff1d0, 2.2); scene.add(key);
  const bloom = new Bloom(renderer, { threshold: 1.0, strength: 0.45, levels: 5 });
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
  bloom.setSize(buf.x, buf.y);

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
    bloom.dispose(); renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
    floor.geometry.dispose(); floor.material.dispose(); scene.environment.dispose();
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
    scene.environmentRotation.y = el / 2500;
    bloom.render(scene, camera);
    if (el > fadeAt) canvas.style.opacity = String(Math.max(0, 1 - (el - fadeAt) / (end - fadeAt)));
    if (el > end) stop(); else frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
  raining = { stop };
}

