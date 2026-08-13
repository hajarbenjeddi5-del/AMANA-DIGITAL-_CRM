"use client";

import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";
import { Bell, CalendarDays, MonitorSmartphone, ShieldAlert, X } from "lucide-react";
import { registerPushNotifications } from "@/lib/firebase-client";
import { browserNotificationPermission } from "@/lib/browser-notifications";

type Preferences = { notifyCalendar: boolean; notifyClient: boolean; notifyTask: boolean; notifyProject: boolean; notifyBrowser: boolean; notifyMobilePush: boolean; notifyWhatsApp: boolean };
type PermissionState = NotificationPermission | "unsupported";
const labels: Record<keyof Preferences, string> = { notifyCalendar: "Calendar events", notifyClient: "Client activity", notifyTask: "Tasks and deadlines", notifyProject: "Project changes", notifyBrowser: "Browser notifications", notifyMobilePush: "Mobile push notifications", notifyWhatsApp: "WhatsApp event notifications" };
const fetcher = async (url: string) => { const response = await fetch(url, { cache: "no-store" }); if (!response.ok) throw new Error("Could not load notification preferences."); return response.json() as Promise<{ preferences: Preferences }>; };

export function NotificationPreferences({ initial }: { initial: Preferences }) {
  const { data, mutate } = useSWR<{ preferences: Preferences }>("/api/notifications", fetcher, { refreshInterval: 15_000, fallbackData: { preferences: initial } });
  const preferences = data?.preferences ?? initial;
  const [permission, setPermission] = useState<PermissionState>("unsupported");
  const [showHelp, setShowHelp] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refreshPermission = useCallback(() => setPermission(browserNotificationPermission()), []);

  useEffect(() => {
    refreshPermission();
    const onVisible = () => document.visibilityState === "visible" && refreshPermission();
    window.addEventListener("focus", refreshPermission);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("focus", refreshPermission); document.removeEventListener("visibilitychange", onVisible); };
  }, [refreshPermission]);

  const update = async (key: keyof Preferences, value: boolean) => {
    const previous = preferences;
    await mutate({ preferences: { ...preferences, [key]: value } }, false);
    const response = await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ [key]: value }) });
    if (!response.ok) { await mutate({ preferences: previous }, false); throw new Error("Could not save notification preference."); }
    await mutate();
  };

  const enableBrowser = async () => {
    setMessage("");
    const current = browserNotificationPermission();
    setPermission(current);
    if (current === "unsupported") { setMessage("Browser notifications are not supported on this device."); return; }
    if (current === "denied") { setMessage("Notifications are currently blocked by your browser."); setShowHelp(true); return; }
    setBusy(true);
    try {
      const result = await registerPushNotifications();
      const next = browserNotificationPermission();
      setPermission(next);
      if (next === "denied") { await update("notifyBrowser", false); setMessage("Notifications are currently blocked by your browser."); setShowHelp(true); return; }
      if (!result.enabled || next !== "granted") { await update("notifyBrowser", false); setMessage(result.reason || "Notification permission was not enabled."); return; }
      await update("notifyBrowser", true);
      setMessage(result.reason || "Browser notifications are enabled on this device.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Browser notifications could not be enabled.");
      await update("notifyBrowser", false).catch(() => undefined);
    } finally { setBusy(false); refreshPermission(); }
  };

  const blocked = permission === "denied";
  return <section className="profile-form-card notification-settings-card">
    <div className="profile-section-heading"><span>Notifications</span><h2>Notification preferences</h2><p>Choose which CRM updates are delivered to your account and devices.</p></div>
    <div className="notification-preference-list">{(Object.keys(labels) as (keyof Preferences)[]).map(key => <div className={`notification-preference-item ${key === "notifyBrowser" && blocked ? "notification-preference-item-blocked" : ""}`} key={key}>
      <label><span>{key === "notifyCalendar" ? <CalendarDays /> : key === "notifyBrowser" || key === "notifyMobilePush" ? <MonitorSmartphone /> : <Bell />}<span className="notification-preference-copy"><b>{labels[key]}</b>{key === "notifyBrowser" && <small>Show new CRM alerts on this device while the site is open.</small>}</span></span><input type="checkbox" checked={key === "notifyBrowser" ? preferences.notifyBrowser && permission === "granted" : preferences[key]} disabled={key === "notifyBrowser" && (busy || permission === "unsupported")} onChange={event => void (key === "notifyBrowser" ? (event.target.checked ? enableBrowser() : update(key, false)) : update(key, event.target.checked)).catch(error => setMessage(error instanceof Error ? error.message : "Could not save preference."))} /></label>
      {key === "notifyBrowser" && blocked && <div className="browser-permission-warning" role="alert"><span><ShieldAlert />Notifications are currently blocked by your browser.</span><button type="button" className="fix-permissions-button" onClick={() => setShowHelp(true)}>Fix Permissions</button></div>}
    </div>)}</div>
    {message && <div className={`notification-feedback ${blocked ? "notification-feedback-error" : ""}`} role="status">{message}</div>}
    <button className="secondary" type="button" disabled={busy || permission === "unsupported"} onClick={() => void enableBrowser()}><Bell />{busy ? "Requesting permission…" : permission === "granted" ? "Notifications enabled on this device" : "Enable notifications on this device"}</button>
    {showHelp && <div className="permission-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setShowHelp(false)}><div className="permission-modal" role="dialog" aria-modal="true" aria-labelledby="permission-title"><button type="button" className="permission-modal-close" aria-label="Close" onClick={() => setShowHelp(false)}><X /></button><div className="permission-modal-icon"><ShieldAlert /></div><h3 id="permission-title">Allow browser notifications</h3><p>Your browser has blocked notifications. Websites cannot change a denied permission automatically.</p><ol><li>Click the lock or site-controls icon beside the address bar.</li><li>Open <strong>Notifications</strong>.</li><li>Change <strong>Block</strong> to <strong>Allow</strong>.</li><li>Refresh this page and enable notifications again.</li></ol><div className="permission-modal-actions"><button className="secondary" type="button" onClick={() => setShowHelp(false)}>Close</button><button className="primary" type="button" onClick={() => window.location.reload()}>Refresh page</button></div></div></div>}
  </section>;
}
