// Collabefy Admin-Only Web Push Service Worker
// Scope: /admin (does not intercept fetch or interfere with public routes)

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = {
      title: "Collabefy Admin Alert",
      body: event.data.text(),
      url: "/admin",
    };
  }

  const title = payload.title || "Collabefy Admin Alert";
  const body = payload.body || "New administrative activity requires your attention.";
  const destinationUrl =
    typeof payload.url === "string" && payload.url.startsWith("/admin")
      ? payload.url
      : "/admin";

  const options = {
    body,
    icon: "/media/logo.png",
    badge: "/media/logo.png",
    tag: payload.tag || payload.eventType || "collabefy-admin-alert",
    renotify: false,
    requireInteraction: payload.priority === "HIGH",
    data: {
      url: destinationUrl,
      notificationId: payload.notificationId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl = event.notification?.data?.url || "/admin";
  const targetPath =
    typeof rawUrl === "string" && rawUrl.startsWith("/admin") && !rawUrl.startsWith("//")
      ? rawUrl
      : "/admin";

  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            return client.navigate(targetUrl).then(() => client.focus());
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
