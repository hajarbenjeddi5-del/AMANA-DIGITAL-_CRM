self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { notification: { title: "Amana Digital CRM", body: event.data?.text() } }; }
  const notification = payload.notification || payload.data || {};
  const data = payload.data || {};
  event.waitUntil(self.registration.showNotification(notification.title || "Amana Digital CRM", {
    body: notification.body || notification.message || "You have a new notification.",
    icon: "/favicon.svg", badge: "/favicon.svg", tag: data.eventId ? `calendar-${data.eventId}` : undefined,
    data: { url: data.url || "/#/calendar", eventId: data.eventId || null }, renotify: true,
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "/#/calendar", self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => client.url.startsWith(self.location.origin));
    if (existing) { existing.navigate(destination); return existing.focus(); }
    return clients.openWindow(destination);
  }));
});
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
