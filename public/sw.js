// Only shows notifications and opens the right page on a tap. It keeps nothing for offline use.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // A message we cannot read still has to show something.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Pakto", {
      body: message.body || "",
      icon: "/icon-192.png",
      // Android draws only its outline, in the status bar.
      badge: "/badge-96.png",
      lang: "bg",
      tag: message.tag,
      data: { href: message.href },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data && event.notification.data.href;
  const safe = typeof href === "string" && /^\/app(\/|\?|$)/.test(href);
  const target = new URL(safe ? href : "/app", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      const open = windows.find((client) =>
        new URL(client.url).pathname.startsWith("/app"),
      );
      if (open) {
        try {
          await open.focus();
          await open.navigate(target);
          return;
        } catch {
          // The window cannot be moved: open a new one.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
