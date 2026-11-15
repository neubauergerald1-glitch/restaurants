/* Offline-Cache: App-Dateien werden beim ersten Besuch gespeichert. */
const CACHE = "restaurants-v1";
const FILES = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "data/restaurants.json", "data/meta.json", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-180.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.hostname.endsWith("tile.openstreetmap.org")) return; // Kartenkacheln nicht dauerhaft speichern
  const keep = url.origin === location.origin || url.hostname.includes("fonts.g");
  // Netzwerk zuerst (für Updates), bei Offline aus dem Cache
  e.respondWith(fetch(req).then(res => {
    if (keep && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
