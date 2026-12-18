/*
 * WeilHub service worker
 * Cachuje POUZE veřejné statické soubory (JS/CSS/fonty/ikony). Stránky,
 * API odpovědi a soubory materiálů se nikdy neukládají – soukromá data
 * tak nemohou uniknout do cache zařízení. Offline se zobrazí jen
 * jednoduchá stránka s informací o chybějícím připojení.
 */
// v2: nová mezipaměť (stará mohla držet soubory jiné verze a staré ikony)
const CACHE = "weilhub-static-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/* Jen soubory s otiskem v názvu (nemění se). Ikony se berou ze sítě, aby se nová ikona projevila. */
function isStaticAsset(url) {
  return url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            // Ukládat jen opravdové styly/skripty, ne chybové nebo HTML odpovědi
            if (res.ok && !(res.headers.get("content-type") || "").includes("text/html")) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Navigace: vždy ze sítě, při výpadku jen informativní offline stránka
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
  }
});

/* ------------------------------------------------------------------ push
 * Upozornění z WeilHubu (nový test, úkol, oznámení, změna rozvrhu…).
 * Obsah upozornění posílá server; tady se jen zobrazí a po klepnutí
 * otevře odpovídající stránka (jen v rámci WeilHubu).
 */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "WeilHub";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/192",
      badge: "/icons/192",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.focus().then((c) => (c && "navigate" in c ? c.navigate(target) : undefined));
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
