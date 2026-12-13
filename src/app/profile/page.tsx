"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { formatCurrency, formatNumber, formatDate } from "@/lib/utils";
import { PlatformIcon } from "@/components/PlatformIcons";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import {
  ShieldCheck,
  Plus,
  Check,
  ExternalLink,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  TrendingUp,
  DollarSign,
  Wallet,
  RefreshCw,
  Copy,
  Layers,
  X,
  Save,
} from "lucide-react";
import { PlatformType } from "@/types";
import { ImageUploadField } from "@/components/admin/ImageUploadField";

interface UserProfile {
  id: string;
  email: string;
  role: string;
  status: string;
  creatorProfile?: {
    creatorCode?: string | null;
    fullName?: string | null;
    displayName: string;
    handle: string;
    bio?: string;
    avatarUrl?: string;
    socialAccounts?: string;
    walletAddress?: string;
    totalEarnings: number;
    totalViews: number;
    isVerified: boolean;
  };
}

interface JoinedCampaign {
  id: string;
  campaignId: string;
  creatorCode: string | null;
  creatorName: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  tikTokUrl: string | null;
  otherPlatform: string | null;
  otherPlatformUrl: string | null;
  additionalInfo: string | null;
  status: string;
  appliedAt: string;
  updatedAt: string;
  campaign: {
    id: string;
    title: string;
    slug: string;
    brandName: string;
    brandLogoUrl: string | null;
    coverImage: string | null;
    status: string;
    rewardRateCpm: number;
  };
}

interface Submission {
  id: string;
  campaignId: string;
  platform: string;
  contentUrl: string;
  submittedAt: string;
  status: "PENDING" | "VERIFIED" | "REJECTED" | "FLAGGED";
  reportedViews: number;
  verifiedViews: number;
  rewardAmount: number;
  campaign?: {
    title: string;
    slug?: string;
    rewardRateCpm: number;
  };
}

interface BalanceData {
  totalEarnings: number;
  totalViews: number;
  ledger: Array<{
    id: string;
    type: string;
    amount: number;
    description: string;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    amount: number;
    status: string;
    paymentMethod: string;
    requestedAt: string;
  }>;
}

export default function ProfilePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [joinedCampaigns, setJoinedCampaigns] = useState<JoinedCampaign[]>([]);
  const [clipperMemberships, setClipperMemberships] = useState<any[]>([]);
  const [clipperApplications, setClipperApplications] = useState<any[]>([]);
  const [clipperNotifications, setClipperNotifications] = useState<any[]>([]);
  const [joiningFromDash, setJoiningFromDash] = useState<string | null>(null);
  const [dashActionMsg, setDashActionMsg] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [balance, setBalance] = useState<BalanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"campaigns" | "submissions" | "earnings" | "settings">("campaigns");
  const [copiedCode, setCopiedCode] = useState(false);

  // Manage campaign links modal state
  const [editingParticipation, setEditingParticipation] = useState<JoinedCampaign | null>(null);
  const [linkForm, setLinkForm] = useState({
    instagramUrl: "",
    youtubeUrl: "",
    tikTokUrl: "",
    otherPlatform: "",
    otherPlatformUrl: "",
    additionalInfo: "",
  });
  const [savingLinks, setSavingLinks] = useState(false);
  const [linksError, setLinksError] = useState<string | null>(null);

  // Profile edit states
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [socials, setSocials] = useState<any[]>([]);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Withdrawal state
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawMethod, setWithdrawMethod] = useState<"STRIPE" | "USDC" | "BANK_WIRE">("STRIPE");
  const [withdrawDestination, setWithdrawDestination] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // New social channel input
  const [newPlatform, setNewPlatform] = useState<PlatformType>("tiktok");
  const [newHandle, setNewHandle] = useState("");
  const [newUrl, setNewUrl] = useState("");

  const fetchData = async () => {
    try {
      setLoading(true);

      // Check if logged in
      const resUser = await apiGet<{ success: boolean; data: { user: UserProfile } }>("/api/v1/auth/me").catch(() => null);
      if (!resUser?.data?.user) {
        if (typeof window !== "undefined") {
          window.location.href = "/login?redirect=/profile";
        }
        return;
      }

      const u = resUser.data.user;
      setUser(u);
      setBio(u.creatorProfile?.bio || "Verified creator on the Collabefy performance marketing network.");
      setAvatarUrl(u.creatorProfile?.avatarUrl || "");
      setWalletAddress(u.creatorProfile?.walletAddress || "");

      // Parse social accounts
      if (u.creatorProfile?.socialAccounts) {
        try {
          const parsed = JSON.parse(u.creatorProfile.socialAccounts);
          if (Array.isArray(parsed)) setSocials(parsed);
        } catch {
          setSocials([]);
        }
      }

      // Fetch Joined Campaigns, Clipper Dashboard, Submissions and Finance
      const [partRes, clipperRes, subsRes, balRes] = await Promise.all([
        apiGet<{ success: boolean; data: JoinedCampaign[] }>("/api/v1/participations/my").catch(() => ({ data: [] })),
        apiGet<{ success: boolean; data: { memberships: any[]; applications: any[]; notifications: any[] } }>("/api/v1/clipper/dashboard").catch(() => ({ data: null })),
        apiGet<{ success: boolean; data: Submission[] }>("/api/v1/submissions/my").catch(() => ({ data: [] })),
        apiGet<{ success: boolean; data: BalanceData }>("/api/v1/finance/balance").catch(() => ({ data: null })),
      ]);

      if (partRes?.data) setJoinedCampaigns(partRes.data);
      if (clipperRes?.data) {
        setClipperMemberships(clipperRes.data.memberships || []);
        setClipperApplications(clipperRes.data.applications || []);
        setClipperNotifications(clipperRes.data.notifications || []);
      }
      setClipperNotifications(clipperRes.data?.notifications || []);
      if (subsRes?.data) setSubmissions(subsRes.data);
      if (balRes?.data) setBalance(balRes.data);
    } catch (err) {
      console.error("Failed to load profile data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    setSaved(false);
    setSaveError(null);
    try {
      await apiPatch("/api/v1/auth/profile", {
        bio,
        avatarUrl,
        walletAddress,
        socialAccounts: JSON.stringify(socials),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err: any) {
      setSaveError(err.message || "Failed to save profile changes.");
    }
  };

  const handleAddSocial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHandle || !newUrl) return;
    const updated = [
      ...socials,
      {
        id: `sa-${Date.now()}`,
        platform: newPlatform,
        handle: newHandle,
        profileUrl: newUrl,
        status: "unverified",
        verificationMethod: "manual_link",
        connectedAt: new Date().toISOString(),
      },
    ];
    setSocials(updated);
    setNewHandle("");
    setNewUrl("");
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    setWithdrawSuccess(null);
    setWithdrawing(true);

    const amt = parseFloat(withdrawAmount);
    if (!amt || amt <= 0) {
      setWithdrawError("Please enter a valid amount.");
      setWithdrawing(false);
      return;
    }

    try {
      const res = await apiPost<{ success: boolean; data: any }>("/api/v1/finance/withdraw", {
        amount: amt,
        paymentMethod: withdrawMethod,
        destinationDetails: withdrawDestination || user?.email || "Account on file",
      });

      if (res?.data) {
        setWithdrawSuccess(`Withdrawal request of $${amt.toFixed(2)} submitted successfully.`);
        setWithdrawAmount("");
        setWithdrawDestination("");
        // Reload balance & ledger
        const balRes = await apiGet<{ success: boolean; data: BalanceData }>("/api/v1/finance/balance").catch(() => null);
        if (balRes?.data) setBalance(balRes.data);
      }
    } catch (err: any) {
      setWithdrawError(err.message || "Failed to submit withdrawal request.");
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4 md:p-6">
        <div className="flex items-center gap-3 text-sm font-mono text-text-subtle">
          <RefreshCw className="w-4 h-4 text-accent animate-spin" />
          <span>Loading creator workspace...</span>
        </div>
      </div>
    );
  }

  const creatorName = user?.creatorProfile?.displayName || user?.email.split("@")[0] || "Creator";
  const creatorHandle = user?.creatorProfile?.handle || user?.email.split("@")[0] || "handle";
  const totalViews = balance?.totalViews ?? (user?.creatorProfile?.totalViews || 0);
  const totalEarned = balance?.totalEarnings ?? (user?.creatorProfile?.totalEarnings || 0);

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6 md:space-y-8 lg:space-y-10">
        {/* Creator Header Profile Card */}
        <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 lg:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-accent/10 border-2 border-accent/30 overflow-hidden flex items-center justify-center font-mono text-lg sm:text-xl font-bold text-accent shadow-md shrink-0">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={creatorName} className="w-full h-full object-cover" />
                ) : (
                  creatorName.slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-text">{creatorName}</h1>
                  {user?.creatorProfile?.creatorCode && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(user.creatorProfile!.creatorCode!);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded bg-accent/15 border border-accent/30 px-2.5 py-0.5 text-xs font-mono text-accent font-bold hover:bg-accent/20 transition-colors min-h-[40px] min-w-[40px]"
                      title="Copy Permanent Creator ID"
                    >
                      <span>{user.creatorProfile.creatorCode}</span>
                      {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                  <span className="rounded bg-surface-2 border border-border px-2 py-0.5 text-xs font-mono text-text-subtle uppercase">
                    {user?.role || "CREATOR"}
                  </span>
                  {user?.creatorProfile?.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded bg-success/10 text-success border border-success/20 px-2 py-0.5 text-[10px] font-mono min-h-[40px] min-w-[40px]">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-text-subtle mt-1">
                  @{creatorHandle} • {user?.email}
                </div>
                <p className="text-sm text-text-muted mt-2 max-w-xl leading-relaxed line-clamp-2">{bio}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto sm:justify-end">
              <Link
                href="/campaigns"
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-95 transition-opacity shadow-sm min-h-[44px] min-w-[44px]"
              >
                <span className="hidden sm:inline">Browse Campaigns</span>
                <span className="sm:hidden">Campaigns</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Real Metrics Bar from Database - Responsive Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mt-6 pt-4 border-t border-border/80">
            <div className="rounded-lg border border-border/60 bg-surface-2 p-3 md:p-4">
              <span className="text-[10px] sm:text-[11px] font-mono text-text-subtle uppercase">Audited Views</span>
              <span className="text-lg sm:text-xl font-bold font-mono text-text tabular-nums mt-1 block">
                {formatNumber(totalViews)}
              </span>
            </div>
            <div className="rounded-lg border border-border/60 bg-surface-2 p-3 md:p-4">
              <span className="text-[10px] sm:text-[11px] font-mono text-text-subtle uppercase">Lifetime Earnings</span>
              <span className="text-lg sm:text-xl font-bold font-mono text-accent tabular-nums mt-1 block">
                {formatCurrency(totalEarned)}
              </span>
            </div>
            <div className="rounded-lg border border-border/60 bg-surface-2 p-3 md:p-4">
              <span className="text-[10px] sm:text-[11px] font-mono text-text-subtle uppercase">Active Submissions</span>
              <span className="text-lg sm:text-xl font-bold font-mono text-text tabular-nums mt-1 block">
                {submissions.length}
              </span>
            </div>
            <div className="rounded-lg border border-border/60 bg-surface-2 p-3 md:p-4">
              <span className="text-[10px] sm:text-[11px] font-mono text-text-subtle uppercase">Account Standing</span>
              <span className="text-xs sm:text-sm font-mono text-success flex items-center gap-1.5 mt-2 font-semibold min-h-[40px] min-w-[40px]">
                <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                <span className="hidden sm:inline">Active &amp; In Good Standing</span>
                <span className="sm:hidden">Good Standing</span>
              </span>
            </div>
          </div>
        </div>

        {/* Dashboard Tabs - Responsive Scrollable */}
        <div className="flex border-b border-border mb-6 overflow-x-auto -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 pb-3">
          <nav className="flex gap-1 min-w-max" role="tablist" aria-label="Dashboard sections">
            <button
              onClick={() => setActiveTab("campaigns")}
              role="tab"
              aria-selected={activeTab === "campaigns"}
              className={`whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors border-b-2 -mb-px rounded-t ${
                activeTab === "campaigns"
                  ? "border-accent text-accent font-semibold"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              My Campaigns ({clipperMemberships.length + joinedCampaigns.length})
            </button>
            <button
              onClick={() => setActiveTab("submissions")}
              role="tab"
              aria-selected={activeTab === "submissions"}
              className={`whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors border-b-2 -mb-px rounded-t ${
                activeTab === "submissions"
                  ? "border-accent text-accent font-semibold"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              My Submissions ({submissions.length})
            </button>
            <button
              onClick={() => setActiveTab("earnings")}
              role="tab"
              aria-selected={activeTab === "earnings"}
              className={`whitespace-nowrap px-3 py-2 text-sm font-medium shrink-0 transition-colors border-b-2 -mb-px rounded-t ${
                activeTab === "earnings"
                  ? "border-accent text-accent font-semibold"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              Earnings &amp; Payouts
            </button>
            <button
              onClick={() => setActiveTab("settings")}
              role="tab"
              aria-selected={activeTab === "settings"}
              className={`whitespace-nowrap px-3 py-2 text-sm font-medium shrink-0 transition-colors border-b-2 -mb-px rounded-t ${
                activeTab === "settings"
                  ? "border-accent text-accent font-semibold"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              Profile &amp; Channels
            </button>
            <Link
              href="/submissions/dashboard"
              className="whitespace-nowrap px-3 py-2 text-sm font-medium shrink-0 transition-colors border-b-2 -mb-px rounded-t border-transparent text-text-muted hover:text-accent flex items-center gap-1.5 min-h-[44px] min-w-[44px]"
            >
              <span className="hidden sm:inline">Intake Submissions</span>
              <span className="sm:hidden">Intake</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </nav>
        </div>

        {/* Tab 0: My Campaigns (Clipper Dashboard) */}
        {activeTab === "campaigns" && (
          <div className="space-y-4 md:space-y-6">
            {/* Clipper Notifications */}
            {clipperNotifications.length > 0 && (
              <div className="rounded-xl border border-accent/25 bg-accent/5 p-4 space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-accent font-semibold">
                  Clipper Notifications
                </div>
                <div className="space-y-1.5">
                  {clipperNotifications.slice(0, 5).map((n: any, idx: number) => (
                    <div key={n.id || idx} className="text-xs text-text-muted flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-h-[40px] min-w-[40px]">
                      <span>{n.message}</span>
                      {n.createdAt && (
                        <span className="text-[10px] font-mono text-text-subtle shrink-0">
                          {formatDate(n.createdAt)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {dashActionMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                {dashActionMsg}
              </div>
            )}

            {/* Approved & Joined Clipper Campaigns (CampaignMembership) */}
            <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
              <div className="p-4 md:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-text">Clipper Joined Campaigns</h3>
                  <span className="text-xs text-text-subtle">
                    Campaigns you have been approved for and officially joined as a Clipper.
                  </span>
                </div>
                <button
                  onClick={fetchData}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-surface-2 text-xs font-mono text-text hover:bg-surface-3 transition-colors min-h-[40px] min-w-[40px]"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-accent" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>

              {clipperMemberships.length === 0 ? (
                <div className="p-6 md:p-10 text-center space-y-3">
                  <Layers className="w-7 h-7 sm:w-8 sm:h-8 text-text-subtle mx-auto" />
                  <p className="text-sm font-medium text-text">No active Clipper memberships yet</p>
                  <p className="text-xs text-text-muted max-w-md mx-auto">
                    Open a campaign, click Link Account to submit your Clipper onboarding application, get approved by a moderator on Discord, and then click Join Campaign.
                  </p>
                  <Link
                    href="/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-95 min-h-[44px] min-w-[44px]"
                  >
                    <span>Explore Campaigns</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {clipperMemberships.map((m: any) => {
                    const camp = m.campaign || {};
                    const campSubs = submissions.filter((s) => s.campaignId === m.campaignId);
                    const totalCampViews = campSubs.reduce((acc, s) => acc + (s.verifiedViews || s.reportedViews || 0), 0);
                    const totalCampReward = campSubs.reduce((acc, s) => acc + (s.rewardAmount || 0), 0);
                    return (
                      <div key={m.id} className="p-4 md:p-5 space-y-3 md:space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <div className="w-16 h-10 sm:w-20 sm:h-12 rounded-lg overflow-hidden border border-border bg-surface-2 shrink-0 aspect-video">
                              <img
                                src={camp.coverImage || "/placeholder.png"}
                                alt={camp.title || "Campaign"}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/campaigns/${camp.slug}`}
                                  className="font-semibold text-sm text-text hover:text-accent min-h-[40px] min-w-[40px]"
                                >
                                  {camp.title}
                                </Link>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                  {m.membershipStatus}
                                </span>
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-2 text-text-subtle border border-border">
                                  Campaign: {camp.status}
                                </span>
                              </div>
                              <div className="text-[10px] sm:text-[11px] font-mono text-text-subtle">
                                Joined {formatDate(m.joinedAt)} • Reward: ₹{camp.rewardRate ?? camp.rewardRateCpm ?? 0}/1k views
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Link
                              href={`/campaigns/${camp.slug}`}
                              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:opacity-95 min-h-[40px] min-w-[40px]"
                            >
                              <span className="hidden sm:inline">Submit Content</span>
                              <span className="sm:hidden">Submit</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>

                        {/* Campaign Brief, Audio & Performance Grid - Responsive */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="rounded-lg border border-border/60 bg-surface-2/60 p-3 space-y-1">
                            <div className="text-[9px] sm:text-[10px] font-mono uppercase text-text-subtle">Required Audio Track</div>
                            <div className="text-sm text-text font-medium line-clamp-2">{camp.audioTitle || camp.audioName || "Provided in campaign brief"}</div>
                            {camp.audioUrl && (
                              <a href={camp.audioUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline inline-flex items-center gap-1 text-[10px] min-h-[40px] min-w-[40px]">
                                <span>Open Audio Track</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          <div className="rounded-lg border border-border/60 bg-surface-2/60 p-3 space-y-1">
                            <div className="text-[9px] sm:text-[10px] font-mono uppercase text-text-subtle">Creative Brief &amp; Guidelines</div>
                            <p className="text-xs text-text-muted line-clamp-3">
                              {camp.rules || camp.description || "Follow official Collabefy clipper guidelines."}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/60 bg-surface-2/60 p-3 space-y-1">
                            <div className="text-[9px] sm:text-[10px] font-mono uppercase text-text-subtle">Views &amp; Submissions</div>
                            <div className="font-mono text-text font-semibold">
                              {campSubs.length} submissions • {formatNumber(totalCampViews)} views
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-accent">
                              Earned: {formatCurrency(totalCampReward)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Clipper Onboarding Applications Status */}
            {clipperApplications.length > 0 && (
              <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
                <div className="p-4 md:p-5 border-b border-border">
                  <h3 className="text-base sm:text-lg font-semibold text-text">Clipper Onboarding Applications</h3>
                  <span className="text-xs text-text-subtle">
                    Track your application review status. Only APPROVED applications unlock campaign joining.
                  </span>
                </div>
                <div className="divide-y divide-border/60">
                  {clipperApplications.map((app: any) => {
                    const alreadyMember = clipperMemberships.some((m: any) => m.campaignId === app.campaignId);
                    return (
                      <div key={app.id} className="p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 w-full">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-text">{app.campaign?.title || "Campaign"}</span>
                            <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-surface-2 border border-border text-text-subtle">
                              {app.referenceId}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-accent/10 text-accent border border-accent/20">
                              {app.applicationStatus.replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="text-xs text-text-subtle font-mono">
                            Discord: {app.discordUsername} • IG: @{app.instagramUsername}
                          </div>
                          {(app.moderatorNotes || app.rejectionReason) && (
                            <div className="text-xs text-amber-300/90 mt-1">
                              Moderator note: {app.rejectionReason || app.moderatorNotes}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                          {app.applicationStatus === "APPROVED" && !alreadyMember ? (
                            <button
                              type="button"
                              disabled={joiningFromDash === app.campaignId}
                              onClick={async () => {
                                try {
                                  setJoiningFromDash(app.campaignId);
                                  await apiPost(`/api/v1/campaigns/${app.campaignId}/join-membership`, {});
                                  setDashActionMsg(`Joined ${app.campaign?.title}!`);
                                  await fetchData();
                                } catch (err: any) {
                                  setDashActionMsg(err?.message || "Failed to join campaign.");
                                } finally {
                                  setJoiningFromDash(null);
                                }
                              }}
                              className="w-full sm:w-auto rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50 min-h-[40px] min-w-[40px]"
                            >
                              {joiningFromDash === app.campaignId ? "Joining..." : "Join Campaign Now"}
                            </button>
                          ) : (
                            <a
                              href={app.discordTicketUrl || "https://discord.com/channels/1574350293192282202/1580844957206454394"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-surface-2 text-xs font-semibold text-text hover:text-accent min-h-[40px] min-w-[40px]"
                            >
                              <span className="hidden sm:inline">Talk to a Moderator</span>
                              <span className="sm:hidden">Moderator</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
              <div className="p-4 md:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-text">Other Campaign Participations</h3>
                  <span className="text-xs text-text-subtle">
                    Manage your campaign participations and campaign-specific social media profiles.
                  </span>
                </div>
              </div>

              {joinedCampaigns.length === 0 ? (
                <div className="p-6 md:p-12 text-center space-y-3">
                  <Layers className="w-7 h-7 sm:w-8 sm:h-8 text-text-subtle mx-auto" />
                  <p className="text-sm font-medium text-text">You haven&apos;t joined any campaigns yet</p>
                  <p className="text-xs text-text-muted max-w-sm mx-auto">
                    Browse active campaigns, click Join Campaign, and submit the social media channels you want to use for each campaign.
                  </p>
                  <Link
                    href="/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-95 min-h-[44px] min-w-[44px]"
                  >
                    <span>Explore Campaigns</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {joinedCampaigns.map((item) => {
                    const canEditLinks =
                      !["COMPLETED", "ARCHIVED", "CANCELLED"].includes(item.campaign.status) &&
                      !["REJECTED", "COMPLETED", "WITHDRAWN"].includes(item.status);
                    return (
                      <div key={item.id} className="p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-2/30 transition-colors">
                        <div className="flex items-start gap-4 w-full">
                          <div className="w-16 h-10 sm:w-20 sm:h-12 rounded-lg overflow-hidden border border-border bg-surface-2 shrink-0 aspect-video">
                            <img
                              src={item.campaign.coverImage || "/placeholder.png"}
                              alt={item.campaign.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="space-y-1 w-full">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/campaigns/${item.campaign.slug}`}
                                className="font-semibold text-sm text-text hover:text-accent min-h-[40px] min-w-[40px]"
                              >
                                {item.campaign.title}
                              </Link>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-accent/10 text-accent border border-accent/20">
                                {item.status.replace("_", " ")}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-2 text-text-subtle border border-border">
                                Campaign: {item.campaign.status}
                              </span>
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-text-subtle">
                              Joined {formatDate(item.appliedAt)} • Rate: {formatCurrency(item.campaign.rewardRateCpm)}/1k views
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {item.instagramUrl && (
                                <a href={item.instagramUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-pink-500/10 text-pink-400 border border-pink-500/20 text-[10px] font-mono hover:underline flex items-center gap-1 min-h-[40px] min-w-[40px]">
                                  <span>Instagram</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              {item.youtubeUrl && (
                                <a href={item.youtubeUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 text-[10px] font-mono hover:underline flex items-center gap-1 min-h-[40px] min-w-[40px]">
                                  <span>YouTube</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              {item.tikTokUrl && (
                                <a href={item.tikTokUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] font-mono hover:underline flex items-center gap-1 min-h-[40px] min-w-[40px]">
                                  <span>TikTok</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              {item.otherPlatformUrl && (
                                <a href={item.otherPlatformUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-surface-2 text-text border border-border text-[10px] font-mono hover:underline flex items-center gap-1 min-h-[40px] min-w-[40px]">
                                  <span>{item.otherPlatform || "Other"}</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                          {canEditLinks && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingParticipation(item);
                                setLinksError(null);
                                setLinkForm({
                                  instagramUrl: item.instagramUrl || "",
                                  youtubeUrl: item.youtubeUrl || "",
                                  tikTokUrl: item.tikTokUrl || "",
                                  otherPlatform: item.otherPlatform || "",
                                  otherPlatformUrl: item.otherPlatformUrl || "",
                                  additionalInfo: item.additionalInfo || "",
                                });
                              }}
                              className="inline-flex items-center px-3 py-1.5 rounded-md border border-border bg-surface-2 text-xs font-mono text-text hover:border-accent hover:text-accent transition-colors min-h-[40px] min-w-[40px]"
                            >
                              Manage Links
                            </button>
                          )}
                          <Link
                            href={`/campaigns/${item.campaign.slug}`}
                            className="inline-flex items-center px-3 py-1.5 rounded-md bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 transition-colors min-h-[40px] min-w-[40px]"
                          >
                            View Campaign
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Manage Campaign Links Modal - Responsive Drawer on Mobile */}
        {editingParticipation && (
          <div className="fixed inset-0 z-50 flex safe-top safe-bottom">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setEditingParticipation(null)} />
            <div className="relative w-full max-w-md bg-surface-1 border-l border-border flex flex-col h-full overflow-y-auto">
              <div className="p-4 border-b border-border flex items-start justify-between sticky top-0 bg-surface-1 z-10">
                <div>
                  <span className="text-[10px] font-mono text-accent uppercase">Campaign Social Links</span>
                  <h4 className="text-base sm:text-lg font-bold text-text">{editingParticipation.campaign.title}</h4>
                </div>
                <button
                  onClick={() => setEditingParticipation(null)}
                  className="p-2 rounded-md text-text-subtle hover:text-text hover:bg-surface-2 min-h-[40px] min-w-[40px]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {linksError && (
                  <div className="rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
                    {linksError}
                  </div>
                )}

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-mono text-text-subtle block mb-1">Instagram Profile URL</label>
                    <input
                      type="url"
                      value={linkForm.instagramUrl}
                      onChange={(e) => setLinkForm({ ...linkForm, instagramUrl: e.target.value })}
                      placeholder="https://instagram.com/handle"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-text-subtle block mb-1">YouTube Channel URL</label>
                    <input
                      type="url"
                      value={linkForm.youtubeUrl}
                      onChange={(e) => setLinkForm({ ...linkForm, youtubeUrl: e.target.value })}
                      placeholder="https://youtube.com/@channel"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-text-subtle block mb-1">TikTok Profile URL</label>
                    <input
                      type="url"
                      value={linkForm.tikTokUrl}
                      onChange={(e) => setLinkForm({ ...linkForm, tikTokUrl: e.target.value })}
                      placeholder="https://tiktok.com/@handle"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-mono text-text-subtle block mb-1">Other Platform</label>
                      <input
                        type="text"
                        value={linkForm.otherPlatform}
                        onChange={(e) => setLinkForm({ ...linkForm, otherPlatform: e.target.value })}
                        placeholder="e.g. X, Twitch"
                        className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-text-subtle block mb-1">Other URL</label>
                      <input
                        type="url"
                        value={linkForm.otherPlatformUrl}
                        onChange={(e) => setLinkForm({ ...linkForm, otherPlatformUrl: e.target.value })}
                        placeholder="https://x.com/handle"
                        className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border sticky bottom-0 bg-surface-1/95 backdrop-blur">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm("Withdraw from this campaign?")) return;
                      try {
                        setSavingLinks(true);
                        await apiPost(`/api/v1/participations/${editingParticipation.id}/withdraw`);
                        setEditingParticipation(null);
                        fetchData();
                      } catch (err: any) {
                        setLinksError(err.message);
                      } finally {
                        setSavingLinks(false);
                      }
                    }}
                    className="w-full sm:w-auto rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-mono text-danger hover:bg-danger/20 min-h-[44px] min-w-[44px]"
                  >
                    Withdraw
                  </button>
                  <button
                    type="button"
                    disabled={savingLinks}
                    onClick={async () => {
                      setLinksError(null);
                      try {
                        setSavingLinks(true);
                        await apiPatch(`/api/v1/participations/${editingParticipation.id}/links`, linkForm);
                        setEditingParticipation(null);
                        fetchData();
                      } catch (err: any) {
                        setLinksError(err.message || "Failed to update links");
                      } finally {
                        setSavingLinks(false);
                      }
                    }}
                    className="w-full sm:w-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-accent text-accent-ink text-xs font-semibold hover:opacity-95 disabled:opacity-50 min-h-[44px] min-w-[44px]"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingLinks ? "Saving..." : "Save Social Links"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 1: Submissions */}
        {activeTab === "submissions" && (
          <div className="space-y-4 md:space-y-6">
            <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
              <div className="p-4 md:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-text">Content Submissions &amp; Audit Status</h3>
                  <span className="text-xs text-text-subtle">
                    Real-time verification status from the Collabefy audit engine.
                  </span>
                </div>
                <button
                  onClick={fetchData}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-surface-2 text-xs font-mono text-text hover:bg-surface-3 transition-colors min-h-[40px] min-w-[40px]"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-accent" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>

              {submissions.length === 0 ? (
                <div className="p-6 md:p-12 text-center space-y-3">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-surface-2 border border-border flex items-center justify-center mx-auto text-text-subtle">
                    <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <h4 className="text-sm font-semibold text-text">No Submissions Found</h4>
                  <p className="text-xs text-text-muted max-w-sm mx-auto">
                    You have not submitted any clips to active campaigns yet. Browse campaigns to get started!
                  </p>
                  <Link
                    href="/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-95 mt-2 min-h-[44px] min-w-[44px]"
                  >
                    <span>Browse Active Campaigns</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border text-text-subtle bg-surface-2/40">
                        <th className="py-2.5 px-3 font-medium">Campaign</th>
                        <th className="py-2.5 px-3 font-medium">Platform</th>
                        <th className="py-2.5 px-3 font-medium">Submitted</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium text-right">Audited Views</th>
                        <th className="py-2.5 px-3 font-medium text-right">Reward Earned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {submissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-surface-2/30 transition-colors">
                          <td className="py-2.5 px-3 font-sans">
                            <Link
                              href={`/campaigns/${sub.campaign?.slug || ""}`}
                              className="font-semibold text-sm text-text hover:text-accent transition-colors block min-h-[40px] min-w-[40px]"
                            >
                              {sub.campaign?.title || "Campaign"}
                            </Link>
                            <a
                              href={sub.contentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] font-mono text-text-subtle hover:text-text flex items-center gap-1 mt-0.5 truncate max-w-xs min-h-[40px] min-w-[40px]"
                            >
                              <span>{sub.contentUrl}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="capitalize text-sm text-text">{sub.platform}</span>
                          </td>
                          <td className="py-2.5 px-3 text-text-subtle">{formatDate(sub.submittedAt)}</td>
                          <td className="py-2.5 px-3">
                            {sub.status === "VERIFIED" ? (
                              <span className="inline-flex items-center gap-1 rounded bg-success/10 text-success border border-success/20 px-2 py-0.5 text-[10px] font-semibold min-h-[40px] min-w-[40px]">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Verified</span>
                              </span>
                            ) : sub.status === "REJECTED" ? (
                              <span className="inline-flex items-center gap-1 rounded bg-danger/10 text-danger border border-danger/20 px-2 py-0.5 text-[10px] font-semibold min-h-[40px] min-w-[40px]">
                                <span>Rejected</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-warning/10 text-warning border border-warning/20 px-2 py-0.5 text-[10px] font-semibold min-h-[40px] min-w-[40px]">
                                <Clock className="w-3 h-3" />
                                <span>Under 48h Audit</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-text tabular-nums">
                            {formatNumber(sub.verifiedViews || sub.reportedViews || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-accent tabular-nums">
                            {formatCurrency(sub.rewardAmount || 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Earnings & Payouts */}
        {activeTab === "earnings" && (
          <div className="space-y-6 md:space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
              <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-2">
                <span className="text-xs font-mono text-text-subtle uppercase">Settled Lifetime Earnings</span>
                <div className="text-2xl sm:text-3xl font-bold font-mono text-accent tabular-nums">
                  {formatCurrency(totalEarned)}
                </div>
                <p className="text-xs text-text-muted pt-2">Total credited to your account ledger.</p>
              </div>

              <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-2">
                <span className="text-xs font-mono text-text-subtle uppercase">Audited Views Delivered</span>
                <div className="text-2xl sm:text-3xl font-bold font-mono text-text tabular-nums">
                  {formatNumber(totalViews)}
                </div>
                <p className="text-xs text-text-muted pt-2">Qualified views across active brand campaigns.</p>
              </div>

              <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-2">
                <span className="text-xs font-mono text-text-subtle uppercase">Payout Settlement</span>
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <span className="rounded bg-surface-2 border border-border px-2 py-1 text-xs font-mono text-text font-medium">
                    Weekly Automatic &amp; On-Demand
                  </span>
                  <span className="text-xs text-success font-mono font-semibold">Active</span>
                </div>
                <p className="text-xs text-text-muted pt-2">Automated ACH, Stripe Direct &amp; USDC transfers.</p>
              </div>
            </div>

            {/* Request Withdrawal Form Card */}
            <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-accent" />
                <h3 className="text-base sm:text-lg font-semibold text-text">Request Earnings Withdrawal</h3>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Available settled balance is eligible for disbursement. Minimum withdrawal threshold is $50.00.
              </p>

              {withdrawSuccess && (
                <div className="rounded-md border border-success/40 bg-success/10 p-3 text-xs text-success flex items-center gap-2 min-h-[40px] min-w-[40px]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{withdrawSuccess}</span>
                </div>
              )}
              {withdrawError && (
                <div className="rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger flex items-center gap-2 min-h-[40px] min-w-[40px]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{withdrawError}</span>
                </div>
              )}

              <form onSubmit={handleRequestWithdrawal} className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1">
                    Amount ($ USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="50.00"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1">
                    Payout Method
                  </label>
                  <select
                    value={withdrawMethod}
                    onChange={(e) => setWithdrawMethod(e.target.value as any)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                  >
                    <option value="STRIPE">Stripe Direct</option>
                    <option value="USDC">USDC (Base / Solana)</option>
                    <option value="BANK_WIRE">Bank Wire</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1">
                    Destination Details
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Email, IBAN, or Wallet Address"
                    value={withdrawDestination}
                    onChange={(e) => setWithdrawDestination(e.target.value)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent min-h-[44px] min-w-[44px]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={withdrawing}
                    className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink hover:opacity-95 transition-opacity disabled:opacity-50 min-h-[48px] min-w-[48px]"
                  >
                    {withdrawing ? "Submitting..." : "Submit Withdrawal"}
                  </button>
                </div>
              </form>
            </div>

            {/* Earnings Ledger Table */}
            {balance?.ledger && balance.ledger.length > 0 && (
              <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
                <div className="p-4 border-b border-border">
                  <h4 className="text-sm font-semibold text-text">Recent Ledger Activity</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border text-text-subtle bg-surface-2/40">
                        <th className="py-2 px-3 font-medium">Type</th>
                        <th className="py-2 px-3 font-medium">Description</th>
                        <th className="py-2 px-3 font-medium">Date</th>
                        <th className="py-2 px-3 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {balance.ledger.map((entry) => (
                        <tr key={entry.id} className="hover:bg-surface-2/30">
                          <td className="py-2 px-3 font-semibold text-text">{entry.type}</td>
                          <td className="py-2 px-3 text-text-muted">{entry.description}</td>
                          <td className="py-2 px-3 text-text-subtle">{formatDate(entry.createdAt)}</td>
                          <td className="py-2 px-3 text-right font-bold text-accent tabular-nums">
                            {formatCurrency(entry.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Settings & Channels */}
        {activeTab === "settings" && (
          <div className="space-y-6 max-w-3xl">
            {/* Bio and Wallet Card */}
            <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-accent">
                  Creator Profile Details
                </span>
                <button
                  onClick={handleSaveProfile}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink hover:opacity-95 transition-opacity min-h-[40px] min-w-[40px]"
                >
                  {saved ? <Check className="w-3.5 h-3.5" /> : null}
                  <span>{saved ? "Saved to Database" : "Save Changes"}</span>
                </button>
              </div>

              {saveError && (
                <div className="rounded-md border border-danger/40 bg-danger/10 p-3 text-xs text-danger min-h-[40px] min-w-[40px]">
                  {saveError}
                </div>
              )}

              <ImageUploadField
                label="Creator Profile Photo"
                value={avatarUrl}
                onChange={setAvatarUrl}
                aspectRatio="square"
                helperText="Square 1:1 image (e.g. 200x200px)"
              />

              <div>
                <label className="text-xs font-mono text-text-subtle block mb-1.5">Bio Narrative</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface-2 p-3 text-sm text-text placeholder:text-text-subtle focus:border-accent focus:outline-none resize-none leading-relaxed min-h-[80px] min-w-[44px]"
                />
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle block mb-1.5">USDC Wallet Address (Optional)</label>
                <input
                  type="text"
                  placeholder="0x... or Solana pubkey"
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none min-h-[44px] min-w-[44px]"
                />
              </div>
            </div>

            {/* Social channels */}
            <div className="rounded-xl border border-border bg-surface-1 p-4 md:p-6 space-y-5">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-accent block">
                Connected Creator Social Channels
              </span>

              {socials.length === 0 ? (
                <p className="text-xs text-text-subtle">No channels linked yet. Add your social media profiles below.</p>
              ) : (
                <div className="space-y-3">
                  {socials.map((sa) => (
                    <div
                      key={sa.id}
                      className="rounded-md border border-border bg-surface-2 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 w-full min-w-0">
                        <PlatformIcon platform={sa.platform} className="w-4 h-4 text-text shrink-0" />
                        <div className="flex-1 min-w-0">
                          <span className="font-semibold text-text truncate block">{sa.handle}</span>
                          <a
                            href={sa.profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-text-subtle hover:text-accent flex items-center gap-1 text-[11px] font-mono mt-0.5 truncate max-w-xs min-h-[40px] min-w-[40px]"
                          >
                            <span>{sa.profileUrl}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto sm:justify-end">
                        {sa.status === "verified" ? (
                          <span className="inline-flex items-center gap-1 rounded bg-success/10 text-success border border-success/20 px-2 py-0.5 font-mono text-[10px] min-h-[40px] min-w-[40px]">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified OAuth</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-surface-3 text-text-subtle border border-border px-2 py-0.5 font-mono text-[10px] min-h-[40px] min-w-[40px]">
                            <span>Linked Channel</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add social form */}
              <form onSubmit={handleAddSocial} className="pt-4 border-t border-border space-y-3">
                <span className="text-xs font-mono text-text-subtle uppercase block">Link Additional Channel</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={newPlatform}
                    onChange={(e) => setNewPlatform(e.target.value as PlatformType)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-xs font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none min-h-[44px] min-w-[44px]"
                  >
                    <option value="tiktok">TikTok</option>
                    <option value="youtube_shorts">YouTube Shorts</option>
                    <option value="instagram_reels">Instagram Reels</option>
                    <option value="x">X / Twitter</option>
                  </select>
                  <input
                    type="text"
                    placeholder="@handle"
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-xs text-text placeholder:text-text-subtle focus:border-accent focus:outline-none min-h-[44px] min-w-[44px]"
                  />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-xs font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none min-h-[44px] min-w-[44px]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-surface-2 border border-border px-3.5 py-2 text-xs font-medium text-text hover:bg-surface-3 transition-colors min-h-[40px] min-w-[40px]"
                >
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Connect Channel</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
