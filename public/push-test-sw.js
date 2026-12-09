// THROWAWAY push trial (2026-12-09, staging only). Shows pushes; no fetch handler,
// so it never affects how the site's pages load.
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "ISC Brewers Guild", {
      body: d.body || "",
      icon: "/tap-card/icon-192.png",
      data: { url: d.url || "/push-test" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/push-test";
  event.waitUntil(self.clients.openWindow(url));
});
