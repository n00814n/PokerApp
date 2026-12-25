/* Poker-Kasse: Service Worker für den Offline-Start.
   Seite: erst Netz (max. 3 s), sonst die gespeicherte Version. Icons/Manifest/fx3d.v*.js: aus dem Cache, im Hintergrund aktualisiert.
   Passt eine neue 3D-Datei nicht mehr zur alten Seite, bekommt sie eine neue Nummer im Namen (hier, in index.html und package.json).
   GitHub Pages erlaubt dem Browser, Dateien 10 Minuten aus seinem eigenen Zwischenspeicher zu nehmen. Deshalb wird hier überall
   ausdrücklich nachgefragt (no-cache/reload), sonst erscheint nach einem Update trotz Neustart noch die alte Version.
   Bei Änderungen an index.html muss hier nichts geändert werden, die Seite wird bei jedem Online-Start aktualisiert. */
const CACHE = "poker-kasse-v5";
const SHELL = ["./", "index.html", "fx3d.v4.js", "manifest.webmanifest", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(r => { clearTimeout(t); resolve(r); }, err => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (req.mode === "navigate") {
    const net = fetch(req.url, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith(withTimeout(net, 3000).catch(() =>
      caches.match("index.html").then(r => r || net)));
    return;
  }
  // aus dem Cache liefern und im Hintergrund aktualisieren, damit nichts veraltet
  const net = fetch(req.url, { cache: "no-cache" }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || net));
});
