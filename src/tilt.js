// Bewegung für alle Spiegelungen: eine gemeinsame Quelle statt vieler einzelner.
// Neigen des Geräts (oder die Maus) setzt nur ein Ziel. Eine gedämpfte Feder läuft diesem Ziel mit der vollen
// Bildrate des Displays nach. Dadurch gibt es kein Ruckeln durch Sensor-Zittern und keine Sprünge zwischen den Messwerten.
// Ist alles in Ruhe, steht die Schleife still und kostet keinen Akku.
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const STIFF = 200, DAMP = 28;            // Feder: folgt in etwa 0,14 s und schwingt nicht nach (sonst wirkt das Metall flüssig)
const RANGE = 0.36;                      // Neigung in Bogenmaß (rund 20°), bei der die Spiegelung fast ganz ausgelenkt ist
const REST_S = 7;                        // so schnell wird eine neue Haltung zur Ruhelage
const WAKE = 0.012, SLEEP = 0.0015;
const SWAY_MS = 3500, PAUSE_MS = 15000, IDLE_MS = 120000, SWAY_FRAME = 1000 / 30;

const pos = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, goal = { x: 0, y: 0 };
const subs = new Set();
let raf = 0, last = 0, lastEmit = 0, swayFrom = 0, swayUntil = 0, lastInput = performance.now(), dirty = false, swayTimer = 0;

export const tilt = { x: 0, y: 0, rest: true };   // rest: die Bewegung ist zu Ende, dieses Bild bleibt stehen
export function onTilt(fn) { subs.add(fn); return () => subs.delete(fn); }

const moving = () => Math.abs(goal.x - pos.x) + Math.abs(goal.y - pos.y) > SLEEP || Math.abs(vel.x) + Math.abs(vel.y) > SLEEP * 4;

function step(dt) {
  // kleine feste Schritte, damit sich die Feder bei 30, 60 und 120 Hz gleich verhält
  for (let left = dt; left > 0; left -= 1 / 240) {
    const h = Math.min(left, 1 / 240);
    for (const a of ["x", "y"]) {
      vel[a] += ((goal[a] - pos[a]) * STIFF - vel[a] * DAMP) * h;
      pos[a] += vel[a] * h;
    }
  }
}
function emit(now, rest = false) {
  // sanftes Wiegen in den Glanz-Phasen, weich ein- und ausgeblendet
  let sx = 0, sy = 0;
  if (now < swayUntil) {
    const t = (now - swayFrom) / (swayUntil - swayFrom), k = Math.sin(Math.PI * t) ** 2;
    sx = Math.sin(t * Math.PI * 2) * 0.55 * k; sy = Math.sin(t * Math.PI * 3) * 0.2 * k;
  }
  tilt.x = pos.x + sx; tilt.y = pos.y + sy;
  lastEmit = now; dirty = false; tilt.rest = rest;
  for (const fn of subs) fn(tilt);
}
function frame(now) {
  raf = 0;
  const active = moving();
  if (active) { step(last ? Math.min(0.1, (now - last) / 1000) : 1 / 60); }
  last = now;
  if (active || dirty || (now < swayUntil && now - lastEmit > SWAY_FRAME - 2)) emit(now);
  if (moving() || now < swayUntil) raf = requestAnimationFrame(frame);
  else {
    pos.x = goal.x; pos.y = goal.y; vel.x = vel.y = 0; last = 0;
    emit(now, true); schedule();
  }
}
const run = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); };

/** Einmal neu zeichnen, z. B. beim Scrollen */
export function refresh() { dirty = true; run(); }
/** Kurzer Anstoß: das Licht zuckt einmal über das Metall */
export function nudge(x, y) { if (reduced) return; vel.x += x; vel.y += y; run(); }
/** Glanz-Phase: die Spiegelungen wiegen sich ein paar Sekunden */
export function sway(ms = SWAY_MS) {
  if (reduced) return;
  const now = performance.now();
  if (now < swayUntil) return;
  swayFrom = now; swayUntil = now + ms; run();
}
// nächste Glanz-Phase planen, aber nur, solange jemand die App benutzt
function schedule() {
  clearTimeout(swayTimer);
  if (reduced || document.hidden || performance.now() - lastInput > IDLE_MS) return;
  swayTimer = setTimeout(sway, PAUSE_MS);
}
function setGoal(x, y) {
  if (!raf && Math.abs(x - goal.x) + Math.abs(y - goal.y) < WAKE) return; // liegt das Gerät still, bleibt auch die Schleife still
  goal.x = x; goal.y = y; run();
}

/* ---------- Sensor ---------- */
let bx = null, by = null, lastOri = 0;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let calmUntil = 0;
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  // Schwerkraft im Koordinatensystem des Geräts: anders als beta/gamma springt sie nicht, wenn das Gerät aufrecht steht
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
  const gx = Math.cos(b) * Math.sin(g), gy = Math.sin(b), gz = Math.cos(b) * Math.cos(g);
  // auf den Bildschirm drehen (Hoch- und Querformat)
  const a = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
  const sx = gx * Math.cos(a) + gy * Math.sin(a), sy = gy * Math.cos(a) - gx * Math.sin(a);
  const ax = Math.asin(Math.max(-1, Math.min(1, sx))), ay = Math.atan2(sy, gz);
  const now = performance.now();
  // Während sich der Bildschirm dreht, bleiben die Spiegelungen stehen: Safari braucht die Zeit zum Umbauen der Seite
  if (now < calmUntil) return;
  if (bx === null) { bx = ax; by = ay; }
  const k = 1 - Math.exp(-Math.min(0.2, (now - lastOri) / 1000) / REST_S); lastOri = now;
  bx += (ax - bx) * k; by = wrap(by + wrap(ay - by) * k);
  setGoal(Math.tanh((ax - bx) / RANGE), Math.tanh(wrap(ay - by) / RANGE));
}
let asked = false;
function enable() {
  if (asked) return; asked = true;
  const D = window.DeviceOrientationEvent;
  if (!D) return;
  const go = () => addEventListener("deviceorientation", onOrient);
  // iOS fragt einmal nach Erlaubnis und nur nach einem Tippen
  if (typeof D.requestPermission === "function") D.requestPermission().then(r => { if (r === "granted") go(); }).catch(() => { asked = false; });
  else go();
}

export function initTilt() {
  if (reduced) return;
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission !== "function") enable();
  document.addEventListener("click", enable, true);
  const rebase = () => {
    bx = by = null; calmUntil = performance.now() + 700;
    goal.x = goal.y = pos.x = pos.y = vel.x = vel.y = 0; swayUntil = 0; refresh();
  };
  addEventListener("orientationchange", rebase);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener("change", rebase);
  if (matchMedia("(pointer: fine)").matches)
    addEventListener("pointermove", e => setGoal((e.clientX / innerWidth) * 1.6 - 0.8, (e.clientY / innerHeight) * 1.2 - 0.6), { passive: true });
  const wake = () => { const idle = performance.now() - lastInput > IDLE_MS; lastInput = performance.now(); if (idle) sway(); else if (!raf) schedule(); };
  addEventListener("pointerdown", wake, { passive: true });
  addEventListener("keydown", wake);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(swayTimer); cancelAnimationFrame(raf); raf = 0; last = 0; }
    else { bx = by = null; sway(); }
  });
}
