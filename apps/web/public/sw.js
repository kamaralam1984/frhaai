/* Frha AI service worker: installable app + offline communication board and keyboard.
 * - Static assets (/_next/static, images, icons): cache-first (they are content-hashed).
 * - Vision models + wasm: cached after first use so eye control starts faster next time.
 * - Pages: network-first, falling back to the cached copy, then to /offline.
 * No API responses or personal data are cached; account and admin pages always need the network. */
const VERSION = "frha-v2";
const CORE = ["/offline", "/communicate", "/eye-keyboard", "/dashboard", "/manifest.webmanifest", "/icons/icon-192.png"];

const PRIVATE = /^\/(account|admin|login|register|forgot-password|reset-password)(\/|$)/;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const isStatic = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/images/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/models/") || url.pathname.startsWith("/mediapipe/");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // never cache API calls

  if (isStatic(url)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    if (PRIVATE.test(url.pathname)) {
      e.respondWith(fetch(req).catch(() => caches.match("/offline")));
      return;
    }
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/offline"))),
    );
  }
});
