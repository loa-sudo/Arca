const CACHE_NAME = "arca-pwa-v2";
const PRECACHE_URLS = [
  "/offline",
  "/logo.png",
  "/icon-192.png",
  "/icon-512.png",
  "/fonts/airstrike.ttf",
  "/manifest.webmanifest",
];

function claveHtmlCanonica(urlObj) {
  return new URL(urlObj.pathname || "/", self.location.origin).toString();
}

function claveRscCanonica(urlObj) {
  return new URL(
    `${urlObj.pathname || "/"}?__rsc_offline_v2=1`,
    self.location.origin
  ).toString();
}

async function precachearAssetsDesdeHtml(htmlTexto) {
  if (!htmlTexto) return;
  const matches = htmlTexto.match(/\/_next\/static\/[^"'\s<>)]+/g);
  if (!matches || matches.length === 0) return;

  const unicos = Array.from(new Set(matches));
  const cache = await caches.open(CACHE_NAME);

  await Promise.allSettled(
    unicos.map(async (ruta) => {
      const limpio = ruta.replace(/&amp;/g, "&");
      const existente = await cache.match(limpio);
      if (existente) return;
      const resp = await fetch(limpio, { credentials: "same-origin" });
      if (resp && resp.status === 200) {
        await cache.put(limpio, resp);
      }
    })
  );
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/auth/")) return;
  if (url.pathname.startsWith("/.well-known/")) return;

  const esEstatico =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    /\.(?:png|svg|jpg|jpeg|gif|webp|ico|ttf|woff2)$/i.test(url.pathname);

  if (esEstatico) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return resp;
        });
      })
    );
    return;
  }

  if (request.headers.get("x-offline-warm") === "1") {
    event.respondWith(
      fetch(request).then(async (resp) => {
        if (
          resp &&
          resp.status === 200 &&
          (resp.headers.get("content-type") || "").includes("text/html")
        ) {
          const copyCache = resp.clone();
          const copyInspect = resp.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put(claveHtmlCanonica(url), copyCache);
          void copyInspect
            .text()
            .then((html) => precachearAssetsDesdeHtml(html))
            .catch(() => undefined);
        }
        return resp;
      })
    );
    return;
  }

  if (request.headers.get("RSC") === "1") {
    event.respondWith(
      fetch(request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            void caches
              .open(CACHE_NAME)
              .then((c) => c.put(claveRscCanonica(url), copy));
          }
          return resp;
        })
        .catch(async () => {
          const cachedRsc = await caches.match(claveRscCanonica(url));
          if (cachedRsc) return cachedRsc;
          return Response.error();
        })
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copyReq = resp.clone();
            const copyCanon = resp.clone();
            const copyInspect = resp.clone();
            void caches.open(CACHE_NAME).then(async (c) => {
              await c.put(request, copyReq);
              await c.put(claveHtmlCanonica(url), copyCanon);
            });
            void copyInspect
              .text()
              .then((html) => precachearAssetsDesdeHtml(html))
              .catch(() => undefined);
          }
          return resp;
        })
        .catch(async () => {
          const exacto = await caches.match(request);
          if (exacto) return exacto;
          const canonico = await caches.match(claveHtmlCanonica(url));
          if (canonico) return canonico;
          const raiz = await caches.match(
            new URL("/", self.location.origin).toString()
          );
          if (raiz && url.pathname === "/") return raiz;
          const offlinePage = await caches.match("/offline");
          return (
            offlinePage ||
            new Response(
              "Sin conexión. Abre /offline para consultar tu caché local.",
              {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              }
            )
          );
        })
    );
  }
});
