// Chrom-Fotostudio: eine einzige Lichtumgebung für alles, was in der App nach Gold oder Silber aussieht.
// Die Umgebung steht als GLSL-Funktion chromeEnv(richtung) bereit. Die Tasten rechnen direkt damit (chrome.js),
// Titel, Pik und Münzen bekommen sie als Umgebungs-Textur (studioEnv). So spiegelt alles denselben Raum.
import * as THREE from "three";

/* Chrom wirkt nur dann wie Chrom, wenn sich harte Hell-Dunkel-Kanten darin spiegeln:
   heller Himmel, dunkle scharfe Horizontlinie, Boden mit Widerschein und schmale, sehr helle Lichtleisten. */
export const ENV_GLSL = `
float eBand(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) - smoothstep(b - s, b + s, x); }
vec3 chromeEnv(vec3 d) {
  float az = atan(d.x, d.z), y = d.y;
  // Horizont leicht gewellt, damit die Kante auf breiten Flächen nicht wie mit dem Lineal gezogen wirkt
  float h = y + 0.035 * sin(az * 2.0 + 0.6) + 0.015 * sin(az * 5.0);
  // Himmel: am Horizont gleißend, darüber stahlgrau, ganz oben wieder hell
  vec3 sky = mix(vec3(1.25, 1.22, 1.16), vec3(0.46, 0.49, 0.54), smoothstep(0.0, 0.34, h));
  sky = mix(sky, vec3(1.0, 1.02, 1.05), smoothstep(0.55, 0.95, h));
  // Boden: direkt unter dem Horizont fast schwarz, nach unten heller, mit etwas Filzgrün
  vec3 floorC = mix(vec3(0.03, 0.028, 0.026), vec3(0.46, 0.43, 0.40), smoothstep(-0.10, -0.66, h));
  floorC += vec3(0.0, 0.016, 0.008) * eBand(h, -0.7, -0.12, 0.12);
  vec3 c = mix(floorC, sky, smoothstep(-0.012, 0.012, h));
  // große Softbox oben und Lichtleisten rundherum
  c += vec3(3.6, 3.5, 3.3) * eBand(h, 0.50, 0.66, 0.018) * (0.35 + 0.65 * eBand(abs(az), -0.1, 1.25, 0.05));
  // stehende Lichtleisten; im blanken Boden spiegeln sie sich schwächer noch einmal
  float up = eBand(h, 0.03, 0.9, 0.03) + 0.30 * eBand(h, -0.62, -0.05, 0.05);
  c += vec3(4.6, 4.4, 4.1) * up * (eBand(az, -0.98, -0.86, 0.02) + 0.5 * eBand(az, -0.78, -0.74, 0.012));
  c += vec3(4.2, 4.2, 4.3) * up * (eBand(az, 0.50, 0.58, 0.018) + eBand(az, 1.25, 1.42, 0.02) + 0.5 * eBand(az, 0.64, 0.67, 0.012));
  c += vec3(3.0, 3.0, 3.1) * up * eBand(abs(az), 2.2, 2.45, 0.03);
  // helle Kante am Boden, spiegelt sich in den unteren Fasen
  c += vec3(1.9, 1.8, 1.7) * eBand(h, -0.90, -0.80, 0.02);
  return c;
}`;

export function studioEnv(renderer, size = 512) {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vD; ${ENV_GLSL} void main() { gl_FragColor = vec4(chromeEnv(normalize(vD)), 1.0); }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), mat); s.add(ball);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0, 0.1, 100, { size }).texture; pm.dispose();
  ball.geometry.dispose(); mat.dispose();
  return t;
}
