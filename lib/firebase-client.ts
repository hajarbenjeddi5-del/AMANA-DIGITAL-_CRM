"use client";

export async function registerPushNotifications() {
  if (!("serviceWorker" in navigator) || !("Notification" in window)) return { enabled: false, reason: "Push notifications are not supported." };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { enabled: false, reason: "Notification permission was not granted." };
  const response = await fetch("/api/notifications/config", { cache: "no-store" });
  const result = await response.json() as { configured: boolean; config: Record<string, string> & { vapidKey: string } };
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  if (!result.configured) return { enabled: true, reason: "Browser notifications enabled; Firebase delivery is awaiting configuration." };
  const [{ initializeApp, getApps }, { getMessaging, getToken }] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  const { vapidKey, ...firebaseConfig } = result.config;
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error("Firebase did not issue a device token.");
  await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fcmToken: token, notifyBrowser: true, notifyMobilePush: true }) });
  return { enabled: true, token };
}
