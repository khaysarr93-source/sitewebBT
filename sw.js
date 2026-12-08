/**
 * BARAKA TRANSIT — Service Worker (PWA & chargement rapide hors ligne partiel)
 */
const CACHE_NAME = "baraka-transit-v10";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./services.html",
  "./produits.html",
  "./tarifs.html",
  "./suivi.html",
  "./apropos.html",
  "./contact.html",
  "./commande.html",
  "./mentions-legales.html",
  "./404.html",
  "./css/styles.css",
  "./js/config.js",
  "./js/main.js",
  "./js/calculator.js",
  "./js/tracking.js",
  "./js/contact.js",
  "./js/order.js",
  "./js/products.js",
  "./js/partners.js",
  "./assets/images/logo.svg",
  "./assets/images/logo-light.svg",
  "./assets/images/logo-officiel.svg",
  "./assets/images/logo-officiel-hd.png",
  "./assets/images/hero-logistics.svg",
  "./assets/images/warehouse-freight.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.endsWith("/admin.html")) return;

  // Stratégie Network-First pour les pages HTML, styles CSS et scripts JS
  if (
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js")
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }

  // Cache-First avec mise à jour en arrière-plan pour CSS/JS/Images
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
