"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import {
  Bell,
  CheckCheck,
  FileCheck,
  UserPlus,
  ShieldCheck,
  Hash,
  Link2,
  DollarSign,
  Settings,
} from "lucide-react";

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

function getEventIcon(eventType: string) {
  switch (eventType) {
    case "CONTENT_SUBMISSION":
      return <FileCheck className="w-4 h-4 text-accent shrink-0" />;
    case "CAMPAIGN_APPLICATION":
      return <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />;
    case "USER_REGISTRATION":
      return <UserPlus className="w-4 h-4 text-cyan-400 shrink-0" />;
    case "DISCORD_SUBMISSION":
      return <Hash className="w-4 h-4 text-purple-400 shrink-0" />;
    case "ACCOUNT_SUBMISSION":
      return <Link2 className="w-4 h-4 text-amber-400 shrink-0" />;
    case "WITHDRAWAL_REQUEST":
      return <DollarSign className="w-4 h-4 text-emerald-400 shrink-0" />;
    default:
      return <Bell className="w-4 h-4 text-accent shrink-0" />;
  }
}

export function AdminNotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotifItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiGet<{
        success: boolean;
        data: { notifications: AdminNotifItem[]; unreadCount: number };
      }>("/api/v1/admin/notifications?limit=12");
      if (res?.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleNotificationClick = async (item: AdminNotifItem) => {
    setOpen(false);
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      apiPatch(`/api/v1/admin/notifications/${item.id}/read`, {}).catch(() => {});
    }
    const safeUrl =
      item.destinationUrl && item.destinationUrl.startsWith("/admin")
        ? item.destinationUrl
        : "/admin";
    router.push(safeUrl);
  };

  const handleMarkAllRead = async () => {
    try {
      await apiPost("/api/v1/admin/notifications/read-all", {});
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          fetchNotifications();
        }}
        aria-label="Admin Notifications"
        className="relative p-2 rounded-lg border border-border bg-surface-2 text-text-muted hover:text-text hover:border-border-strong transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-accent-ink text-[10px] font-mono font-bold flex items-center justify-center shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-border bg-surface-1 shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-text">Admin Alerts</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-mono font-bold">
                  {unreadCount} NEW
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-accent hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <Link
                href="/admin/notifications"
                onClick={() => setOpen(false)}
                className="p-1 rounded hover:bg-surface-3 text-text-subtle hover:text-text"
                title="Notification & Device Settings"
              >
                <Settings className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-subtle">
                No admin notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors hover:bg-surface-2 ${
                    !n.isRead ? "bg-accent/5" : ""
                  }`}
                >
                  <div className="mt-0.5">{getEventIcon(n.eventType)}</div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          !n.isRead ? "text-text" : "text-text-muted"
                        }`}
                      >
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-text-muted line-clamp-2 leading-relaxed">
                      {n.message}
                    </p>
                    <div className="text-[10px] font-mono text-text-subtle">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border bg-surface-2 flex items-center justify-between text-xs">
            <Link
              href="/admin/notifications"
              onClick={() => setOpen(false)}
              className="text-accent hover:underline font-medium"
            >
              View All &amp; Device Setup →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
