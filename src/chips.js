// Chip-Modell: Texturen im Design der App, mit echtem Goldring und goldenem Strichkranz (Metall über eine Metall-/Rauheitskarte).
import * as THREE from "three";
import { GOLD_SRGB } from "./gfx.js";

export const R = 1;      // Chip-Radius
export const H = 0.17;   // Chip-Höhe

export function isLight(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
}
const S = 512;
// draw(ctx, metal): metal = true zeichnet die Metall-/Rauheitskarte (G = Rauheit, B = Metall)
function face(color, label, metal) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"), k = S / 100;
  x.scale(k, k); x.translate(50, 50);
  const light = isLight(color), insert = light ? "#1f5fbf" : "#fbf8ef";
  const plastic = "rgb(0,105,0)", lacquer = "rgb(0,80,0)", gold = "rgb(0,55,255)";
  const fill = (col, mcol) => { x.fillStyle = metal ? mcol : col; };
  fill(color, plastic); x.beginPath(); x.arc(0, 0, 50, 0, Math.PI * 2); x.fill();
  // Randeinlagen
  fill(insert, plastic);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 2, w = 0.13;
    x.beginPath(); x.arc(0, 0, 50, a - w, a + w); x.arc(0, 0, 37, a + w * 1.05, a - w * 1.05, true); x.closePath(); x.fill();
  }
  if (!metal) { x.strokeStyle = "rgba(0,0,0,.28)"; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, 37, 0, Math.PI * 2); x.stroke(); }
  // goldener Strichkranz
  fill(GOLD_SRGB, gold);
  for (let i = 0; i < 24; i++) { x.save(); x.rotate(i * Math.PI / 12); x.fillRect(-1.1, -34.8, 2.2, 4.6); x.restore(); }
  // Goldring um das Inlay
  x.beginPath(); x.arc(0, 0, 29.6, 0, Math.PI * 2); x.fill();
  // Inlay
  if (metal) { x.fillStyle = lacquer; }
  else { const g = x.createRadialGradient(-4, -5, 2, 0, 0, 28); g.addColorStop(0, "#fffdf5"); g.addColorStop(1, "#e6dcc2"); x.fillStyle = g; }
  x.beginPath(); x.arc(0, 0, 26.6, 0, Math.PI * 2); x.fill();
  if (!metal) {
    const fs = label.length > 3 ? 15 : label.length > 2 ? 18 : 23;
    x.fillStyle = light ? "#1a140b" : color;
    x.font = `800 ${fs}px Inter, -apple-system, "Helvetica Neue", sans-serif`;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.rotate(-Math.PI / 2); // so steht die Schrift aufrecht, wenn man von vorne auf den Chip schaut
    x.fillText(label, 0, 1);
  }
  return c;
}
function side(color, metal) {
  const W = 512, Hh = 32, c = document.createElement("canvas"); c.width = W; c.height = Hh;
  const x = c.getContext("2d"), insert = isLight(color) ? "#1f5fbf" : "#fbf8ef";
  x.fillStyle = metal ? "rgb(0,120,0)" : color; x.fillRect(0, 0, W, Hh);
  const w = W * 0.30 / (Math.PI * 2);
  x.fillStyle = metal ? "rgb(0,120,0)" : insert;
  for (let i = 0; i < 6; i++) x.fillRect(((i + 0.25) / 6) * W - w / 2, 0, w, Hh);
  if (!metal) {
    const sh = x.createLinearGradient(0, 0, 0, Hh);
    sh.addColorStop(0, "rgba(0,0,0,.25)"); sh.addColorStop(.18, "rgba(0,0,0,0)"); sh.addColorStop(.82, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.3)");
    x.fillStyle = sh; x.fillRect(0, 0, W, Hh);
  }
  return c;
}
// Höhenkarte für die Prägung: Randeinlagen und Goldring erhaben, Strichkranz eingeprägt, Inlay leicht vertieft
function faceBump() {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"), k = S / 100;
  x.scale(k, k); x.translate(50, 50);
  x.fillStyle = "#808080"; x.beginPath(); x.arc(0, 0, 50, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#9a9a9a";
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 2, w = 0.13;
    x.beginPath(); x.arc(0, 0, 50, a - w, a + w); x.arc(0, 0, 37, a + w * 1.05, a - w * 1.05, true); x.closePath(); x.fill();
  }
  x.strokeStyle = "#5c5c5c"; x.lineWidth = 1.2; x.beginPath(); x.arc(0, 0, 37, 0, Math.PI * 2); x.stroke();
  x.fillStyle = "#4a4a4a";
  for (let i = 0; i < 24; i++) { x.save(); x.rotate(i * Math.PI / 12); x.fillRect(-1.1, -34.8, 2.2, 4.6); x.restore(); }
  x.strokeStyle = "#c8c8c8"; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 28.1, 0, Math.PI * 2); x.stroke();
  x.fillStyle = "#707070"; x.beginPath(); x.arc(0, 0, 26.6, 0, Math.PI * 2); x.fill();
  x.filter = "blur(0.6px)"; x.drawImage(c, -50, -50, 100, 100);
  return c;
}
let bumpTex = null;
const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const cache = new Map(), ghosts = new Map();
export function chipMaterials(color, label) {
  const key = color + "|" + label;
  let m = cache.get(key);
  if (m) { cache.delete(key); cache.set(key, m); return m; } // zuletzt benutzt nach hinten
  // beim Ziehen im Farbwähler entstehen viele Farben: alte, nicht mehr benutzte Materialien freigeben
  while (cache.size >= 40) {
    const [oldKey, old] = cache.entries().next().value;
    cache.delete(oldKey);
    const g = ghosts.get(oldKey); ghosts.delete(oldKey);
    for (const x of [...old, ...(g || [])]) { for (const t of [x.map, x.roughnessMap, x.metalnessMap]) if (t) t.dispose(); x.dispose(); } // bumpMap wird geteilt und bleibt
  }
  const fMap = tex(face(color, label, false), true), fOrm = tex(face(color, label, true), false);
  const sMap = tex(side(color, false), true), sOrm = tex(side(color, true), false);
  const base = { metalness: 1, roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.2 };
  if (!bumpTex) bumpTex = tex(faceBump(), false);
  const faceMat = new THREE.MeshPhysicalMaterial({ ...base, map: fMap, roughnessMap: fOrm, metalnessMap: fOrm, bumpMap: bumpTex, bumpScale: 1.6 });
  m = [new THREE.MeshPhysicalMaterial({ ...base, map: sMap, roughnessMap: sOrm, metalnessMap: sOrm }), faceMat, faceMat];
  cache.set(key, m);
  return m;
}
export function ghostMaterials(color, label) {
  const key = color + "|" + label;
  let m = ghosts.get(key);
  if (!m) {
    m = chipMaterials(color, label).map(x => { const c = x.clone(); c.transparent = true; c.opacity = 0.25; c.depthWrite = false; return c; });
    ghosts.set(key, m);
  }
  return m;
}
export const chipGeo = new THREE.CylinderGeometry(R, R, H, 72, 1);
