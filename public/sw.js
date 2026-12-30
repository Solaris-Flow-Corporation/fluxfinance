// Cache only the public fallback. Authenticated pages and API traffic stay on the network.
const cacheName = "flux-offline-v1"
const fallback = "/offline.html"

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(new Request(fallback, { cache: "reload" }))))
})

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("flux-offline-") && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener("fetch", event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== "GET" || request.mode !== "navigate" ||
      url.origin !== self.location.origin ||
      !["/", "/login", "/register", "/contributions", "/reports"].includes(url.pathname)) return

  event.respondWith(fetch(request).catch(async () =>
    (await caches.match(fallback, { cacheName })) ?? Response.error()
  ))
})
