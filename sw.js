/* Service worker: يخلي التطبيق يفتح بدون نت بعد أول تحميل */
var CACHE = "drphone-intake-v3";
var FILES = [
  "./",
  "index.html",
  "css/app.css",
  "js/config.js",
  "js/qrcode.js",
  "js/devices-data.js",
  "js/storage.js",
  "js/app.js",
  "manifest.webmanifest",
  "fonts/plex-ar-Regular.woff2",
  "fonts/plex-ar-SemiBold.woff2",
  "fonts/plex-ar-Bold.woff2",
  "assets/logo.png",
  "assets/mark-tile.png",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png"
];

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(FILES.map(function (f) {
        return c.add(new Request(f, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (ev) {
  if (ev.request.method !== "GET") return;
  ev.respondWith(
    caches.match(ev.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(ev.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(ev.request, copy); }).catch(function () {});
        return res;
      }).catch(function () {
        return caches.match("index.html");
      });
    })
  );
});
