"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from "@/lib/api-client";
import {
  Bell,
  BellRing,
  Smartphone,
  Monitor,
  Trash2,
  CheckCheck,
  Send,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";

interface PushSubscriptionItem {
  id: string;
  deviceLabel: string;
  userAgent?: string | null;
  isActive: boolean;
  lastUsedAt?: string | null;
  createdAt: string;
}

interface NotificationPreferences {
  campaignApplications: boolean;
  contentSubmissions: boolean;
  userRegistrations: boolean;
  discordSubmissions: boolean;
  accountSubmissions: boolean;
  withdrawalRequests: boolean;
}

interface AdminNotifItem {
  id: string;
  eventType: string;
  priority: string;
  title: string;
  message: string;
  destinationUrl: string;
  isRead: boolean;
  createdAt: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function AdminNotificationsPage() {
  const router = useRouter();

  const [vapidConfigured, setVapidConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<string>("default");
  const [isCurrentDeviceRegistered, setIsCurrentDeviceRegistered] = useState(false);

  const [subscriptions, setSubscriptions] = useState<PushSubscriptionItem[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    campaignApplications: true,
    contentSubmissions: true,
    userRegistrations: true,
    discordSubmissions: true,
    accountSubmissions: true,
    withdrawalRequests: true,
  });

  const [notifications, setNotifications] = useState<AdminNotifItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const checkCurrentBrowserSubscription = useCallback(async () => {
    if (typeof window === "undefined") return;
    if ("Notification" in window) {
      setPermissionState(Notification.permission);
    } else {
      setPermissionState("unsupported");
      return;
    }

    if ("serviceWorker" in navigator && "PushManager" in window) {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/admin");
        if (reg) {
          const existing = await reg.pushManager.getSubscription();
          setIsCurrentDeviceRegistered(Boolean(existing));
        }
      } catch {
        // ignore
      }
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [vapidRes, subsRes, prefRes, notifRes] = await Promise.all([
        apiGet<{ success: boolean; data: { configured: boolean; publicKey: string | null } }>(
          "/api/v1/admin/notifications/vapid-public-key"
        ).catch(() => null),
        apiGet<{ success: boolean; data: PushSubscriptionItem[] }>(
          "/api/v1/admin/notifications/subscriptions"
        ).catch(() => null),
        apiGet<{ success: boolean; data: NotificationPreferences }>(
          "/api/v1/admin/notifications/preferences"
        ).catch(() => null),
        apiGet<{
          success: boolean;
          data: {
            notifications: AdminNotifItem[];
            unreadCount: number;
            pagination: { totalPages: number };
          };
        }>(`/api/v1/admin/notifications?page=${page}&limit=20&unreadOnly=${unreadOnly}`).catch(
          () => null
        ),
      ]);

      if (vapidRes?.data) {
        setVapidConfigured(vapidRes.data.configured);
        setVapidPublicKey(vapidRes.data.publicKey);
      }
      if (subsRes?.data) setSubscriptions(subsRes.data);
      if (prefRes?.data) setPreferences(prefRes.data);
      if (notifRes?.data) {
        setNotifications(notifRes.data.notifications || []);
        setUnreadCount(notifRes.data.unreadCount || 0);
        setTotalPages(notifRes.data.pagination?.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    checkCurrentBrowserSubscription();
    loadAll();
  }, [checkCurrentBrowserSubscription, loadAll]);

  const handleEnableBrowserNotifications = async () => {
    setFeedback(null);
    if (typeof window === "undefined") return;

    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setFeedback({
        type: "err",
        text: "This browser does not support Web Push notifications. Use Chrome on Android or Desktop.",
      });
      return;
    }

    if (!vapidConfigured || !vapidPublicKey) {
      setFeedback({
        type: "err",
        text: "Server VAPID keys are not configured yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to .env.",
      });
      return;
    }

    try {
      setRegistering(true);
      const permission = await Notification.requestPermission();
      setPermissionState(permission);

      if (permission !== "granted") {
        setFeedback({
          type: "err",
          text:
            permission === "denied"
              ? "Notifications are blocked in your browser settings. Please allow notifications for this site and try again."
              : "Notification permission was dismissed.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/admin-sw.js", {
        scope: "/admin",
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const keyBytes = urlBase64ToUint8Array(vapidPublicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes as unknown as BufferSource,
        });
      }

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        throw new Error("Browser returned an incomplete push subscription.");
      }

      await apiPost("/api/v1/admin/notifications/subscriptions", {
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
      });

      setIsCurrentDeviceRegistered(true);
      setFeedback({
        type: "ok",
        text: "This device is now registered for instant Collabefy admin push notifications!",
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Failed to register this device for push notifications.",
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleRemoveDevice = async (id: string) => {
    try {
      setFeedback(null);
      await apiDelete(`/api/v1/admin/notifications/subscriptions/${id}`);
      setFeedback({ type: "ok", text: "Device removed." });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to remove device." });
    }
  };

  const handleSendTest = async () => {
    try {
      setTesting(true);
      setFeedback(null);
      const res = await apiPost<{
        success: boolean;
        data: { delivery: { sent: number; failed: number; expired: number } };
      }>("/api/v1/admin/notifications/test", {});
      const d = res?.data?.delivery;
      setFeedback({
        type: "ok",
        text: `Test notification queued! Push delivered to ${d?.sent ?? 0} device(s)${
          d?.failed ? ` (${d.failed} failed)` : ""
        }.`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to send test notification." });
    } finally {
      setTesting(false);
    }
  };

  const handleTogglePreference = async (key: keyof NotificationPreferences) => {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    try {
      setSavingPrefs(true);
      await apiPut("/api/v1/admin/notifications/preferences", next);
    } catch (err: any) {
      setPreferences(preferences);
      setFeedback({ type: "err", text: err?.message || "Failed to update preferences." });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleMarkRead = async (item: AdminNotifItem) => {
    if (!item.isRead) {
      await apiPatch(`/api/v1/admin/notifications/${item.id}/read`, {}).catch(() => {});
    }
    const safeUrl =
      item.destinationUrl && item.destinationUrl.startsWith("/admin")
        ? item.destinationUrl
        : "/admin";
    router.push(safeUrl);
  };

  const handleMarkAllRead = async () => {
    await apiPost("/api/v1/admin/notifications/read-all", {}).catch(() => {});
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent text-xs font-mono uppercase tracking-wider mb-1">
            <BellRing className="w-4 h-4" />
            Admin-Only Push &amp; Alert Center
          </div>
          <h1 className="text-2xl font-bold text-white">Notifications &amp; Devices</h1>
          <p className="text-sm text-white/55 mt-1">
            Register your Android phone and desktop browser to receive instant Collabefy alerts even when the tab is closed.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition self-start sm:self-center"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Device Registration & Test Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-[#0D1117] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">This Device Status</h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                isCurrentDeviceRegistered && permissionState === "granted"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30"
              }`}
            >
              {isCurrentDeviceRegistered && permissionState === "granted"
                ? "REGISTERED"
                : permissionState === "denied"
                ? "BLOCKED IN BROWSER"
                : "NOT REGISTERED"}
            </span>
          </div>

          <p className="text-xs text-white/60 leading-relaxed">
            Click <strong>Enable Notifications</strong> on each device you want to receive alerts on (e.g. your Desktop Chrome and your Android Chrome). Notifications use your device&apos;s native sound and respect silent mode.
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={registering}
              onClick={handleEnableBrowserNotifications}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-95 disabled:opacity-50"
            >
              <BellRing className="w-4 h-4" />
              <span>
                {registering
                  ? "Registering Device..."
                  : isCurrentDeviceRegistered
                  ? "Re-Sync This Device"
                  : "Enable Notifications"}
              </span>
            </button>

            <button
              type="button"
              disabled={testing}
              onClick={handleSendTest}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testing ? "Sending..." : "Send Test Notification"}</span>
            </button>
          </div>

          {/* Registered Devices List */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-white/45">
              Registered Devices ({subscriptions.length})
            </div>
            {subscriptions.length === 0 ? (
              <div className="text-xs text-white/45 py-2">
                No devices registered yet.
              </div>
            ) : (
              <div className="space-y-2">
                {subscriptions.map((sub) => {
                  const isMobile = (sub.deviceLabel || "").toLowerCase().includes("android");
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-black/40 border border-white/10 p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isMobile ? (
                          <Smartphone className="w-4 h-4 text-accent shrink-0" />
                        ) : (
                          <Monitor className="w-4 h-4 text-accent shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {sub.deviceLabel}
                          </div>
                          <div className="text-[11px] text-white/45 font-mono">
                            {sub.isActive ? "Active" : "Expired"} •{" "}
                            {sub.lastUsedAt
                              ? `Last used ${new Date(sub.lastUsedAt).toLocaleDateString()}`
                              : `Added ${new Date(sub.createdAt).toLocaleDateString()}`}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDevice(sub.id)}
                        className="p-1.5 rounded-md text-rose-300 hover:bg-rose-500/15"
                        title="Remove device"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Category Preferences */}
        <div className="rounded-xl bg-[#0D1117] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Notification Categories</h2>
            {savingPrefs && (
              <span className="text-[11px] font-mono text-accent">Saving...</span>
            )}
          </div>
          <div className="space-y-2.5">
            {[
              {
                key: "contentSubmissions" as const,
                label: "New Content Submissions (High Priority)",
                desc: "Immediate alert when a clipper submits video links for review.",
              },
              {
                key: "campaignApplications" as const,
                label: "New Campaign Applications",
                desc: "Alert when a clipper submits an onboarding application to join a campaign.",
              },
              {
                key: "userRegistrations" as const,
                label: "New User Registrations",
                desc: "Alert when a new account registers on Collabefy.",
              },
              {
                key: "discordSubmissions" as const,
                label: "Discord Submissions",
                desc: "Alert on new submissions from /discord-submissions.",
              },
              {
                key: "accountSubmissions" as const,
                label: "Account Bio Verifications (/accountsubmission)",
                desc: "Alert when a clipper submits an account for bio verification.",
              },
              {
                key: "withdrawalRequests" as const,
                label: "Payout / Withdrawal Requests",
                desc: "Alert when a creator requests a payout.",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-lg bg-black/30 border border-white/10 p-3 cursor-pointer hover:border-white/20"
              >
                <div>
                  <div className="text-xs font-semibold text-white">{item.label}</div>
                  <div className="text-[11px] text-white/50 mt-0.5">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences[item.key]}
                  onChange={() => handleTogglePreference(item.key)}
                  className="mt-1 accent-accent h-4 w-4 rounded"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Notification History */}
      <div className="rounded-xl bg-[#0D1117] border border-white/10 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-bold text-white">Notification History</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-mono font-bold">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setUnreadOnly((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                unreadOnly
                  ? "bg-accent text-black border-accent"
                  : "bg-white/5 text-white/75 border-white/10"
              }`}
            >
              {unreadOnly ? "Showing Unread" : "Unread Only"}
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-accent"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-white/50">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="p-10 text-center text-xs text-white/45">No notifications found.</div>
        ) : (
          <div className="divide-y divide-white/5">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => handleMarkRead(n)}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.03] transition ${
                  !n.isRead ? "bg-accent/5" : ""
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
                    <span className="text-sm font-semibold text-white">{n.title}</span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-white/60">
                      {n.eventType.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-xs text-white/70">{n.message}</p>
                  <div className="text-[11px] font-mono text-white/40">
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent shrink-0">
                  <span>Open</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-white/10 text-xs text-white/60">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded bg-white/5 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded bg-white/5 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
