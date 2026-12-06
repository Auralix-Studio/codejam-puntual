// Service worker de Puntual: permite instalar la web como app y abrirla aunque la señal sea mala.
// Las páginas se piden primero a la red (siempre la versión nueva) y, sin red, salen de la copia.
// Los archivos con huella (/assets/…), las fuentes y los íconos se sirven de la copia.
// La API (/api/…) nunca se guarda: el cálculo necesita al servidor y no se deben guardar datos de viajes.
// Responsable: Jhonstyn Vega (interfaz).
const CACHE = "puntual-v1";
const INICIALES = ["/", "/app/", "/manifest.webmanifest", "/icono.svg", "/logo.svg", "/icono-192.png"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((c) => c.addAll(INICIALES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  const url = new URL(pedido.url);
  if (pedido.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (pedido.mode === "navigate") {
    evento.respondWith(
      fetch(pedido)
        .then((r) => {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put(pedido, copia));
          return r;
        })
        .catch(() => caches.match(pedido).then((r) => r ?? caches.match("/app/"))),
    );
    return;
  }
  evento.respondWith(
    caches.match(pedido).then(
      (guardada) =>
        guardada ??
        fetch(pedido).then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(CACHE).then((c) => c.put(pedido, copia));
          }
          return r;
        }),
    ),
  );
});
