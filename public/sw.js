/* Service worker minimal (PWA) — cache du shell + offline basique.
   N'intercepte JAMAIS /api/* ni les origines externes (Firebase, OpenAI/Anthropic…). */
const CACHE = "webmail-shell-v11";
const SHELL = ["/", "/icone/mail/icon-192.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // externe → réseau direct
  if (url.pathname.startsWith("/api")) return; // dynamique/auth → jamais en cache

  // Navigations : réseau d'abord, repli sur le shell en cache si hors-ligne.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("/").then((r) => r || Response.error()))
    );
    return;
  }

  // Assets statiques : cache d'abord, sinon réseau (et mise en cache).
  if (
    url.pathname.startsWith("/_next/static") ||
    /\.(png|jpg|jpeg|svg|webp|ico|woff2?|css|js)$/.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            // Une erreur mise en cache resterait servie pour toujours.
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
  }
});

// Notifications : contenu préparé par `src/lib/mail/notification.ts`.
const openWindows = () =>
  self.clients.matchAll({ type: "window", includeUncontrolled: true });

/** Pastille de l'icône : fonctionne aussi quand aucune fenêtre n'est ouverte. */
async function showUnread(count) {
  if (typeof count !== "number" || !self.navigator.setAppBadge) return;
  try {
    await (count > 0 ? self.navigator.setAppBadge(count) : self.navigator.clearAppBadge());
  } catch {
    /* le système n'affiche pas de pastille */
  }
}

self.addEventListener("push", (event) => {
  let notice = {};
  try {
    notice = event.data.json();
  } catch {
    /* contenu illisible : le navigateur exige quand même une notification */
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(notice.title || "Nouvel email", {
        body: notice.body || "",
        tag: notice.tag || "webmail",
        icon: "/icone/mail/icon-192.png",
        data: { url: notice.url || "/email", messageId: notice.messageId },
      }),
      showUnread(notice.unread),
      openWindows().then((windows) =>
        windows.forEach((w) => w.postMessage({ type: "new-mail" }))
      ),
    ])
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, messageId } = event.notification.data || {};
  event.waitUntil(
    openWindows().then(async (windows) => {
      const open = windows.find((w) => w.focused) || windows[0];
      if (!open) return self.clients.openWindow(url || "/email");
      // Sans recharger la page : un message en cours d'écriture serait perdu.
      await open.focus().catch(() => undefined);
      open.postMessage({ type: "open-message", messageId });
    })
  );
});
