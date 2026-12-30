const CACHE_NAME = "corner-v2";
const ASSETS = ["./", "./manifest.json", "./icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" }))))
  );
  self.skipWaiting();
});

// Solo borra cachés antiguas de Corner: tuusuario.github.io puede alojar otras webs.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("corner-") && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Con internet abre la versión más reciente. Sin internet, o si tarda más de 3 segundos, la copia guardada.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;

  const fresh = fetch(request.url, { cache: "no-cache" }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE_NAME)).put(request.url, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const saved = (await cache.match(request.url, { ignoreSearch: true })) ||
      (request.mode === "navigate" ? await cache.match("./") : undefined);
    if (!saved) return fresh;
    const slow = new Promise((resolve) => setTimeout(() => resolve(saved), 3000));
    return Promise.race([fresh.then((r) => (r.ok ? r : saved)).catch(() => saved), slow]);
  })());
});
