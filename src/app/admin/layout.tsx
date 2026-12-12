"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { siteConfig } from "@/site.config";
import {
  LayoutDashboard,
  Layers,
  PlusCircle,
  Users,
  History,
  Settings,
  ShieldCheck,
  ExternalLink,
  FileCheck,
  Lock,
  LogOut,
  ShieldAlert,
  DollarSign,
  MessageSquare,
  Hash,
  Globe,
  FileText,
  Menu,
  X,
  Link2,
  Bell,
} from "lucide-react";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";

const ALLOWED_ADMIN_ROLES = ["super_admin", "admin", "campaign_manager", "finance_manager", "support_manager"];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<{ email: string; role: string; department?: string; name?: string }>({
    email: "admin@collabefy.com",
    role: "SUPER_ADMIN",
    department: "Executive Management",
    name: "Platform Administrator",
  });

  useEffect(() => {
    // If on /admin/login, bypass the layout guard
    if (pathname === "/admin/login") {
      setIsAdminAuthenticated(true);
      return;
    }

    if (typeof window !== "undefined") {
      const role = (localStorage.getItem("collabefy_role") || "").toLowerCase();
      const adminToken = localStorage.getItem("collabefy_admin_token");
      const email = localStorage.getItem("collabefy_email") ?? "";

      if (ALLOWED_ADMIN_ROLES.includes(role) && adminToken) {
        try {
          const storedUser = JSON.parse(localStorage.getItem("collabefy_user") || "{}");
          setAdminUser({
            email: storedUser.email || email || "admin@collabefy.com",
            role: storedUser.role || role.toUpperCase(),
            department: storedUser.adminProfile?.department || storedUser.department || "Platform Staff",
            name: storedUser.displayName || storedUser.name || (email ? email.split("@")[0].toUpperCase() : "Admin"),
          });
        } catch {
          setAdminUser({
            email: email || "admin@collabefy.com",
            role: role.toUpperCase(),
            department: "Platform Staff",
            name: "Admin",
          });
        }
        setIsAdminAuthenticated(true);
      } else {
        // Redirect immediately to admin login
        router.replace(`/admin/login?redirect=${encodeURIComponent(pathname)}`);
      }
    }
  }, [pathname, router]);

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/admin", { method: "DELETE" });
    } catch {}
    if (typeof window !== "undefined") {
      localStorage.removeItem("collabefy_admin_token");
      localStorage.removeItem("collabefy_role");
      localStorage.removeItem("collabefy_email");
      localStorage.removeItem("collabefy_user");
    }
    window.location.href = "/admin/login";
  };

  // Dedicated unbranded shell for the admin login page
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  // Loading state while checking localStorage
  if (isAdminAuthenticated === null) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="flex items-center gap-3 text-xs font-mono text-text-subtle">
          <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
          <span>Verifying security credentials...</span>
        </div>
      </div>
    );
  }

  // Access Denied / Locked Security Gate
  if (isAdminAuthenticated === false) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-danger/40 bg-surface-1 p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger/10 text-danger border border-danger/30">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <span className="text-[11px] font-mono font-semibold text-danger uppercase tracking-wider">
              403 Forbidden • Protected Realm
            </span>
            <h2 className="text-xl font-bold text-text mt-1">
              Administrative Access Required
            </h2>
            <p className="text-xs text-text-muted mt-2 leading-relaxed">
              This workspace is restricted to authorized platform personnel. Standard visitor and creator accounts cannot
              access internal moderation, audit logs, or financial controls.
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              href="/admin/login"
              className="w-full flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95 transition-opacity shadow-sm"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Authenticate as Administrator</span>
            </Link>
            <Link
              href="/"
              className="w-full rounded-md border border-border bg-surface-2 px-4 py-2 text-xs font-medium text-text hover:bg-surface-3 transition-colors"
            >
              Return to Public Marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const adminNav = [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Campaigns", href: "/admin/campaigns", icon: Layers },
    { label: "New Campaign", href: "/admin/campaigns/new", icon: PlusCircle },
    { label: "Discord Submissions", href: "/admin/submissions/discord", icon: Hash },
    { label: "Website Signups", href: "/admin/website-signups", icon: Globe },
    { label: "Clipper Applications", href: "/admin/clipper-applications", icon: ShieldCheck },
    { label: "Account Submissions", href: "/admin/account-submissions", icon: Link2 },
    { label: "Campaign Participants", href: "/admin/participants", icon: Users },
    { label: "Campaign Proofs", href: "/admin/submissions", icon: FileCheck },
    { label: "Finance & Payouts", href: "/admin/finance", icon: DollarSign },
    { label: "Creators", href: "/admin/creators", icon: Users },
    { label: "Support Desk", href: "/admin/support", icon: MessageSquare },
    { label: "Audit Log", href: "/admin/audit-log", icon: History },
    { label: "Creator Feed", href: "/admin/creator-feed", icon: FileText },
    { label: "Notifications", href: "/admin/notifications", icon: Bell },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-bg flex flex-col md:flex-row border-t border-border">
      {/* Left Rail Sidebar (Desktop permanent, Mobile collapsible) */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-border bg-surface-1/80 shrink-0 flex flex-col">
        <div className="p-3.5 sm:p-4 border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/media/logo.png"
              alt={siteConfig.name}
              className="h-5 w-5 rounded object-contain"
            />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-text">
              Admin Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <AdminNotificationBell />
            <span className="rounded bg-accent/10 border border-accent/20 px-1.5 py-0.5 text-[10px] font-mono text-accent font-semibold">
              SECURE
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle admin menu"
              className="md:hidden p-1.5 rounded-md border border-border bg-surface-2 text-text hover:text-accent"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className={`${mobileNavOpen ? "flex" : "hidden"} md:flex flex-col flex-1`}>
          {/* Staff Identity */}
          <div className="p-4 border-b border-border/60 flex items-center gap-3 bg-surface-2/30">
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center font-mono text-xs font-bold text-accent shadow-sm">
                {adminUser.email ? adminUser.email.slice(0, 2).toUpperCase() : "AD"}
              </div>
              <span
                className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-surface-1"
                title="Active Session"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs font-semibold text-text truncate" title={adminUser.email}>
                {adminUser.email}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center rounded bg-accent/10 border border-accent/25 px-1.5 py-0.5 text-[9px] font-mono font-semibold uppercase tracking-wider text-accent">
                  {adminUser.role.replace(/_/g, " ")}
                </span>
                <span className="text-[10px] text-text-muted truncate" title={adminUser.department || "Staff"}>
                  {adminUser.department || "Staff"}
                </span>
              </div>
            </div>
          </div>

          {/* Navigation items */}
          <nav className="p-3 space-y-1 flex-1 max-h-[60vh] md:max-h-none overflow-y-auto">
            {adminNav.map((item) => {
              const Icon = item.icon;
              const isActive = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-surface-3 text-accent font-semibold border border-accent/20"
                      : "text-text-muted hover:text-text hover:bg-surface-2"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? "text-accent" : "text-text-subtle"}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Sign Out & Live Directory */}
          <div className="p-3 border-t border-border/60 space-y-1">
            <Link
              href="/campaigns"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center justify-between px-3 py-2 rounded-md text-[11px] font-mono text-text-subtle hover:text-accent transition-colors"
            >
              <span>Public Marketplace</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              onClick={handleSignOut}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-[11px] font-mono text-danger hover:bg-danger/10 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out of Admin</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Admin Content Area */}
      <div className="flex-1 min-w-0 bg-bg p-4 sm:p-6 lg:p-8">
        {children}
      </div>
    </div>
  );
}
