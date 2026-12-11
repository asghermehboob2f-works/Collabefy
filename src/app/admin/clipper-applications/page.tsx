"use client";

import React, { useState, useEffect, useCallback } from "react";
import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api-client";
import {
  ShieldCheck,
  Search,
  Filter,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Lock,
  KeyRound,
  RefreshCw,
  Trash2,
  ExternalLink,
  MessageSquare,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  X,
  FileText,
  History,
  ShieldAlert,
} from "lucide-react";

interface ClipperApplicationItem {
  id: string;
  referenceId: string;
  userId: string;
  campaignId: string;
  discordUsername: string;
  instagramUsername: string;
  instagramProfileUrl: string;
  applicationStatus: string;
  verificationStatus: string;
  assignedModeratorId?: string | null;
  discordTicketId?: string | null;
  discordTicketUrl?: string | null;
  discordTicketStatus?: string | null;
  moderatorNotes?: string | null;
  rejectionReason?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  user: {
    id: string;
    creatorId?: string | null;
    name?: string | null;
    creatorName?: string | null;
    email: string;
    accountStatus?: string | null;
  };
  campaign: {
    id: string;
    title: string;
    slug: string;
    status: string;
    rewardRate: number;
    endDate?: string | null;
  };
  campaignAccount?: {
    id: string;
    accountUsername: string;
    accountEmail?: string | null;
    accountOwnershipType: string;
    authorizationStatus: string;
    hasStoredCredential: boolean;
    credentialMasked: string | null;
    lastCredentialAccessAt?: string | null;
    assignedModeratorId?: string | null;
  } | null;
  membership?: {
    id: string;
    membershipStatus: string;
    joinedAt: string;
  } | null;
}

interface ApplicationDetail extends ClipperApplicationItem {
  campaignAccount?: {
    id: string;
    accountUsername: string;
    accountEmail?: string | null;
    accountOwnershipType: string;
    authorizationStatus: string;
    hasStoredCredential: boolean;
    credentialMasked: string | null;
    lastCredentialAccessAt?: string | null;
    assignedModeratorId?: string | null;
    accessLogs?: Array<{
      id: string;
      moderatorId: string;
      accessType: string;
      accessedAt: string;
      ipAddress?: string | null;
    }>;
  } | null;
  auditLogs?: Array<{
    id: string;
    actorId: string;
    actorRole: string;
    action: string;
    previousStatus?: string | null;
    newStatus?: string | null;
    notes?: string | null;
    createdAt: string;
  }>;
}

const STATUS_BADGE: Record<string, string> = {
  NOT_STARTED: "bg-white/5 text-white/50 border-white/10",
  INCOMPLETE: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  SUBMITTED: "bg-blue-500/10 text-blue-300 border-blue-500/20",
  VERIFICATION_PENDING: "bg-purple-500/10 text-purple-300 border-purple-500/20",
  UNDER_REVIEW: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20",
  APPROVED: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  REJECTED: "bg-rose-500/10 text-rose-300 border-rose-500/20",
  ADDITIONAL_INFO_REQUIRED: "bg-orange-500/10 text-orange-300 border-orange-500/20",
  WITHDRAWN: "bg-white/5 text-white/40 border-white/10",
  SUSPENDED: "bg-red-500/15 text-red-300 border-red-500/25",
};

const VERIFICATION_BADGE: Record<string, string> = {
  UNVERIFIED: "bg-white/5 text-white/50 border-white/10",
  PENDING: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  VERIFIED: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  FLAGGED: "bg-rose-500/10 text-rose-300 border-rose-500/20",
};

function formatDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString();
}

export default function AdminClipperApplicationsPage() {
  const [applications, setApplications] = useState<ClipperApplicationItem[]>([]);
  const [campaigns, setCampaigns] = useState<Array<{ id: string; title: string }>>([]);
  const [stats, setStats] = useState({
    total: 0,
    submitted: 0,
    pendingVerification: 0,
    underReview: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [actionNotes, setActionNotes] = useState("");
  const [moderatorIdInput, setModeratorIdInput] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Credential reveal / rotate state
  const [revealOpen, setRevealOpen] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [revealedCred, setRevealedCred] = useState<{
    accountUsername: string;
    accountEmail?: string | null;
    password: string;
  } | null>(null);
  const [rotatePasswordInput, setRotatePasswordInput] = useState("");
  const [credBusy, setCredBusy] = useState(false);

  const fetchCampaigns = useCallback(async () => {
    try {
      const res = await apiGet<{ success: boolean; data: Array<{ id: string; title: string }> }>(
        "/api/v1/campaigns?limit=100"
      );
      if (res?.data) setCampaigns(res.data);
    } catch {
      // non-fatal
    }
  }, []);

  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (campaignId) params.set("campaignId", campaignId);
      if (status) params.set("status", status);
      if (sortBy) params.set("sortBy", sortBy);
      params.set("page", String(page));
      params.set("limit", "15");

      const res = await apiGet<{
        success: boolean;
        stats: typeof stats;
        data: ClipperApplicationItem[];
        pagination: { totalPages: number };
      }>(`/api/v1/admin/clipper-applications?${params.toString()}`);

      if (res?.success) {
        setApplications(res.data || []);
        if (res.stats) setStats(res.stats);
        setTotalPages(res.pagination?.totalPages || 1);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load clipper applications");
    } finally {
      setLoading(false);
    }
  }, [search, campaignId, status, sortBy, page]);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setDetail(null);
    setActionMsg(null);
    setRevealedCred(null);
    setRevealOpen(false);
    setAdminPasswordInput("");
    setRotatePasswordInput("");
    try {
      setDetailLoading(true);
      const res = await apiGet<{ success: boolean; data: ApplicationDetail }>(
        `/api/v1/admin/clipper-applications/${id}`
      );
      if (res?.data) {
        setDetail(res.data);
        setActionNotes(res.data.moderatorNotes || "");
        setModeratorIdInput(res.data.assignedModeratorId || "");
      }
    } catch (err: any) {
      setActionMsg({ type: "err", text: err?.message || "Failed to load application details" });
    } finally {
      setDetailLoading(false);
    }
  };

  const runModeratorAction = async (
    endpoint: string,
    method: "POST" | "PATCH",
    body: Record<string, any>,
    successLabel: string
  ) => {
    if (!detail) return;
    try {
      setActionBusy(true);
      setActionMsg(null);
      if (method === "POST") {
        await apiPost(`/api/v1/admin/clipper-applications/${detail.id}/${endpoint}`, body);
      } else {
        await apiPatch(`/api/v1/admin/clipper-applications/${detail.id}/${endpoint}`, body);
      }
      setActionMsg({ type: "ok", text: successLabel });
      await openDetail(detail.id);
      await fetchApplications();
    } catch (err: any) {
      setActionMsg({ type: "err", text: err?.message || "Action failed" });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRevealCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.campaignAccount?.id) return;
    try {
      setCredBusy(true);
      setActionMsg(null);
      const res = await apiPost<{
        success: boolean;
        data: { accountUsername: string; accountEmail?: string | null; password: string };
      }>(`/api/v1/admin/campaign-accounts/${detail.campaignAccount.id}/credentials/reveal`, {
        adminPassword: adminPasswordInput,
      });
      if (res?.data) {
        setRevealedCred(res.data);
        setRevealOpen(false);
        setAdminPasswordInput("");
        setActionMsg({ type: "ok", text: "Credential revealed and logged in audit history." });
        await openDetail(detail.id);
      }
    } catch (err: any) {
      setActionMsg({ type: "err", text: err?.message || "Failed to reveal credentials" });
    } finally {
      setCredBusy(false);
    }
  };

  const handleRotateCredential = async () => {
    if (!detail?.campaignAccount?.id || rotatePasswordInput.length < 6) {
      setActionMsg({ type: "err", text: "Enter a new password of at least 6 characters." });
      return;
    }
    try {
      setCredBusy(true);
      setActionMsg(null);
      await apiPost(`/api/v1/admin/campaign-accounts/${detail.campaignAccount.id}/credentials/rotate`, {
        newPassword: rotatePasswordInput,
      });
      setRotatePasswordInput("");
      setRevealedCred(null);
      setActionMsg({ type: "ok", text: "Account credential rotated and re-encrypted." });
      await openDetail(detail.id);
    } catch (err: any) {
      setActionMsg({ type: "err", text: err?.message || "Failed to rotate credential" });
    } finally {
      setCredBusy(false);
    }
  };

  const handleDeleteCredential = async () => {
    if (!detail?.campaignAccount?.id) return;
    try {
      setCredBusy(true);
      setActionMsg(null);
      await apiDelete(`/api/v1/admin/campaign-accounts/${detail.campaignAccount.id}/credentials`);
      setRevealedCred(null);
      setActionMsg({ type: "ok", text: "Stored credential permanently removed from vault." });
      await openDetail(detail.id);
    } catch (err: any) {
      setActionMsg({ type: "err", text: err?.message || "Failed to delete credential" });
    } finally {
      setCredBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent text-xs font-mono uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4" />
            Clipper Onboarding & Access Control
          </div>
          <h1 className="text-2xl font-bold text-white">Clipper Applications</h1>
          <p className="text-sm text-white/55 mt-1">
            Review clipper onboarding applications, verify authorized campaign accounts, and unlock campaign joining.
          </p>
        </div>
        <button
          onClick={fetchApplications}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Applications", value: stats.total, color: "text-white" },
          { label: "Submitted", value: stats.submitted, color: "text-blue-400" },
          { label: "Pending Verification", value: stats.pendingVerification, color: "text-purple-400" },
          { label: "Under Review", value: stats.underReview, color: "text-cyan-400" },
          { label: "Approved", value: stats.approved, color: "text-emerald-400" },
          { label: "Rejected", value: stats.rejected, color: "text-rose-400" },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl bg-[#0D1117] border border-white/10 p-4"
          >
            <div className="text-[11px] font-mono uppercase tracking-wider text-white/45">
              {card.label}
            </div>
            <div className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl bg-[#0D1117] border border-white/10 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search clipper, ref ID, Discord, IG..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-accent/50"
          />
        </div>

        <select
          value={campaignId}
          onChange={(e) => {
            setPage(1);
            setCampaignId(e.target.value);
          }}
          className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-accent/50"
        >
          <option value="">All Campaigns</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-accent/50"
        >
          <option value="">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="VERIFICATION_PENDING">Pending Verification</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="ADDITIONAL_INFO_REQUIRED">Additional Info Required</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="WITHDRAWN">Withdrawn</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-accent/50"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="status">Sort by Status</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#0D1117] border border-white/10 overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-rose-400 text-sm">{error}</div>
        ) : loading ? (
          <div className="p-12 text-center text-white/50 text-sm">Loading clipper applications...</div>
        ) : applications.length === 0 ? (
          <div className="p-12 text-center text-white/45 text-sm">
            No clipper applications match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-mono uppercase tracking-wider text-white/45 bg-white/[0.02]">
                  <th className="py-3 px-4">Clipper</th>
                  <th className="py-3 px-4">Campaign</th>
                  <th className="py-3 px-4">Discord</th>
                  <th className="py-3 px-4">Instagram</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4">Application Status</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-white/[0.02] transition">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white">
                        {app.user?.creatorName || app.user?.name || "Clipper"}
                      </div>
                      <div className="text-xs text-white/45 font-mono">
                        {app.user?.creatorId || app.referenceId}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-white/90 font-medium">{app.campaign?.title}</div>
                      <div className="text-xs text-white/40 font-mono">{app.referenceId}</div>
                    </td>
                    <td className="py-3.5 px-4 text-white/80 font-mono text-xs">
                      {app.discordUsername}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-white/85 text-xs font-mono">@{app.instagramUsername}</div>
                      {app.campaignAccount && (
                        <div className="text-[11px] text-accent/80 font-mono">
                          Acct: @{app.campaignAccount.accountUsername}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                          VERIFICATION_BADGE[app.verificationStatus] || VERIFICATION_BADGE.UNVERIFIED
                        }`}
                      >
                        {app.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                          STATUS_BADGE[app.applicationStatus] || STATUS_BADGE.SUBMITTED
                        }`}
                      >
                        {app.applicationStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-white/55">
                      {formatDate(app.submittedAt || app.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => openDetail(app.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/15 hover:bg-accent/25 text-accent border border-accent/30 text-xs font-semibold transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View / Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-white/10 text-xs text-white/60">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-[#0D1117] border border-white/15 rounded-2xl shadow-2xl overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
              <div>
                <div className="text-xs font-mono text-accent uppercase tracking-wider">
                  Clipper Application Details
                </div>
                <h2 className="text-lg font-bold text-white">
                  {detail ? `${detail.referenceId} — ${detail.campaign?.title}` : "Loading..."}
                </h2>
              </div>
              <button
                onClick={() => setSelectedId(null)}
                className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="p-12 text-center text-white/50 text-sm">Loading application record...</div>
            ) : (
              <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
                {actionMsg && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-medium ${
                      actionMsg.type === "ok"
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {actionMsg.text}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Clipper Information */}
                  <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-accent">
                      Clipper Information
                    </h3>
                    <div className="text-sm text-white font-semibold">
                      {detail.user?.creatorName || detail.user?.name || "Clipper"}
                    </div>
                    <div className="text-xs text-white/60">
                      Creator ID:{" "}
                      <span className="font-mono text-white">{detail.user?.creatorId || detail.userId}</span>
                    </div>
                    <div className="text-xs text-white/60">
                      Email: <span className="text-white">{detail.user?.email}</span>
                    </div>
                    <div className="text-xs text-white/60">
                      Discord: <span className="font-mono text-white">{detail.discordUsername}</span>
                    </div>
                    <div className="text-xs text-white/60 flex items-center gap-2">
                      Instagram:{" "}
                      <a
                        href={detail.instagramProfileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent hover:underline inline-flex items-center gap-1 font-mono"
                      >
                        @{detail.instagramUsername}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Campaign Information */}
                  <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-accent">
                      Campaign Information
                    </h3>
                    <div className="text-sm text-white font-semibold">{detail.campaign?.title}</div>
                    <div className="text-xs text-white/60">
                      Campaign ID: <span className="font-mono text-white">{detail.campaignId}</span>
                    </div>
                    <div className="text-xs text-white/60">
                      Reward Rate: <span className="text-white">₹{detail.campaign?.rewardRate} / 1k views</span>
                    </div>
                    <div className="text-xs text-white/60">
                      Campaign Status: <span className="text-white">{detail.campaign?.status}</span>
                    </div>
                    <div className="text-xs text-white/60">
                      Membership:{" "}
                      <span className="text-emerald-300 font-semibold">
                        {detail.membership ? `${detail.membership.membershipStatus} (Joined)` : "Not Joined Yet"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Account Management & Encrypted Vault */}
                <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-accent flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      Authorized Campaign Account & Encrypted Vault
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        VERIFICATION_BADGE[detail.verificationStatus] || VERIFICATION_BADGE.UNVERIFIED
                      }`}
                    >
                      Verification: {detail.verificationStatus}
                    </span>
                  </div>

                  {detail.campaignAccount ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-white/50">Campaign Account Username:</span>{" "}
                          <span className="font-mono text-white">@{detail.campaignAccount.accountUsername}</span>
                        </div>
                        <div>
                          <span className="text-white/50">Account Email:</span>{" "}
                          <span className="text-white">{detail.campaignAccount.accountEmail || "—"}</span>
                        </div>
                        <div>
                          <span className="text-white/50">Ownership Type:</span>{" "}
                          <span className="text-white">{detail.campaignAccount.accountOwnershipType}</span>
                        </div>
                        <div>
                          <span className="text-white/50">Authorization Status:</span>{" "}
                          <span className="text-emerald-300">{detail.campaignAccount.authorizationStatus}</span>
                        </div>
                        <div>
                          <span className="text-white/50">Credential Storage:</span>{" "}
                          <span className="font-mono text-white">
                            {detail.campaignAccount.hasStoredCredential
                              ? detail.campaignAccount.credentialMasked || "•••••••• (Encrypted AES-256-GCM)"
                              : "No credential stored"}
                          </span>
                        </div>
                        <div>
                          <span className="text-white/50">Last Credential Access:</span>{" "}
                          <span className="text-white">
                            {formatDate(detail.campaignAccount.lastCredentialAccessAt)}
                          </span>
                        </div>
                      </div>

                      {revealedCred && (
                        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
                          <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4" />
                            Decrypted Campaign Account Credential (Audited)
                          </div>
                          <div className="text-white/80 font-mono">
                            Username: @{revealedCred.accountUsername}
                          </div>
                          <div className="text-white font-mono">
                            Password: <span className="select-all bg-black/50 px-2 py-0.5 rounded">{revealedCred.password}</span>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {detail.campaignAccount.hasStoredCredential && (
                          <button
                            type="button"
                            onClick={() => setRevealOpen((v) => !v)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reveal Credentials (Fresh Auth)
                          </button>
                        )}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            value={rotatePasswordInput}
                            onChange={(e) => setRotatePasswordInput(e.target.value)}
                            placeholder="New password to rotate..."
                            className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={credBusy}
                            onClick={handleRotateCredential}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white font-semibold"
                          >
                            Rotate
                          </button>
                        </div>
                        {detail.campaignAccount.hasStoredCredential && (
                          <button
                            type="button"
                            disabled={credBusy}
                            onClick={handleDeleteCredential}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete Credential
                          </button>
                        )}
                      </div>

                      {revealOpen && (
                        <form onSubmit={handleRevealCredential} className="p-3 rounded-lg bg-black/50 border border-white/10 flex flex-wrap items-center gap-2">
                          <input
                            type="password"
                            required
                            value={adminPasswordInput}
                            onChange={(e) => setAdminPasswordInput(e.target.value)}
                            placeholder="Re-enter your Admin password to confirm..."
                            className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
                          />
                          <button
                            type="submit"
                            disabled={credBusy}
                            className="px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold"
                          >
                            {credBusy ? "Verifying..." : "Confirm & Reveal"}
                          </button>
                        </form>
                      )}

                      {detail.campaignAccount.accessLogs && detail.campaignAccount.accessLogs.length > 0 && (
                        <div className="pt-2 border-t border-white/10">
                          <div className="text-[11px] font-mono text-white/45 mb-1">Recent Credential Access Logs</div>
                          <div className="space-y-1 max-h-24 overflow-y-auto">
                            {detail.campaignAccount.accessLogs.map((log) => (
                              <div key={log.id} className="text-[11px] text-white/60 font-mono">
                                {formatDate(log.accessedAt)} · {log.accessType} · Mod: {log.moderatorId} · IP: {log.ipAddress || "—"}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-white/45">No campaign account record attached.</div>
                  )}
                </div>

                {/* Discord & Application Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-2 text-xs">
                    <h3 className="font-mono uppercase tracking-wider text-accent">Discord Ticket</h3>
                    <div>
                      <span className="text-white/50">Discord Username:</span>{" "}
                      <span className="font-mono text-white">{detail.discordUsername}</span>
                    </div>
                    <div>
                      <span className="text-white/50">Ticket ID:</span>{" "}
                      <span className="font-mono text-white">{detail.discordTicketId || "Manual Ticket"}</span>
                    </div>
                    <div>
                      <span className="text-white/50">Ticket Status:</span>{" "}
                      <span className="text-white">{detail.discordTicketStatus || "PENDING_MANUAL"}</span>
                    </div>
                    {detail.discordTicketUrl && (
                      <a
                        href={detail.discordTicketUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-accent hover:underline font-semibold pt-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Open Discord / Ticket
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-2 text-xs">
                    <h3 className="font-mono uppercase tracking-wider text-accent">Application Status</h3>
                    <div>
                      <span className="text-white/50">Reference ID:</span>{" "}
                      <span className="font-mono text-white">{detail.referenceId}</span>
                    </div>
                    <div>
                      <span className="text-white/50">Current Status:</span>{" "}
                      <span className="text-white font-semibold">{detail.applicationStatus}</span>
                    </div>
                    <div>
                      <span className="text-white/50">Submitted At:</span>{" "}
                      <span className="text-white">{formatDate(detail.submittedAt || detail.createdAt)}</span>
                    </div>
                    <div>
                      <span className="text-white/50">Reviewed At:</span>{" "}
                      <span className="text-white">{formatDate(detail.reviewedAt)}</span>
                    </div>
                  </div>
                </div>

                {/* Moderator Actions */}
                <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-4">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-accent">
                    Moderator Actions & Notes
                  </h3>

                  <textarea
                    rows={3}
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="Add internal moderator notes, rejection reason, or requested additional info..."
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-accent/50"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runModeratorAction("approve", "POST", { notes: actionNotes }, "Application approved! Clipper can now join this campaign.")
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve Application
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => {
                        if (!actionNotes.trim()) {
                          setActionMsg({ type: "err", text: "Please enter a rejection reason in the notes box first." });
                          return;
                        }
                        runModeratorAction("reject", "POST", { notes: actionNotes }, "Application rejected.");
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/30 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject Application
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => {
                        if (!actionNotes.trim()) {
                          setActionMsg({ type: "err", text: "Please specify what additional information is required." });
                          return;
                        }
                        runModeratorAction(
                          "request-information",
                          "POST",
                          { notes: actionNotes },
                          "Requested additional information from clipper."
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-500/15 text-orange-300 border border-orange-500/30 text-xs font-semibold hover:bg-orange-500/25 disabled:opacity-50"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Request Info
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runModeratorAction("verify-account", "POST", {}, "Campaign account marked as VERIFIED.")
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-xs font-semibold hover:bg-cyan-500/25 disabled:opacity-50"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Mark Account Verified
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runModeratorAction("notes", "POST", { notes: actionNotes }, "Internal notes saved.")
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Save Notes
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runModeratorAction(
                          "status",
                          "PATCH",
                          { applicationStatus: "SUSPENDED", moderatorNotes: actionNotes || "Suspended by moderator" },
                          "Application suspended."
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/15 text-red-300 border border-red-500/30 text-xs font-semibold hover:bg-red-500/25 disabled:opacity-50"
                    >
                      Suspend
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    <input
                      type="text"
                      value={moderatorIdInput}
                      onChange={(e) => setModeratorIdInput(e.target.value)}
                      placeholder="Moderator ID / Email..."
                      className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={actionBusy || !moderatorIdInput.trim()}
                      onClick={() =>
                        runModeratorAction(
                          "assign-moderator",
                          "POST",
                          { moderatorId: moderatorIdInput.trim() },
                          "Moderator assigned."
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white font-semibold disabled:opacity-40"
                    >
                      Assign Moderator
                    </button>
                  </div>
                </div>

                {/* Audit History */}
                <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-2">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-accent flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Audit History
                  </h3>
                  {detail.auditLogs && detail.auditLogs.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {detail.auditLogs.map((log) => (
                        <div key={log.id} className="text-xs text-white/70 flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-1.5">
                          <div>
                            <span className="font-mono text-white font-semibold">{log.action}</span>
                            {log.previousStatus || log.newStatus ? (
                              <span className="text-white/50 ml-2">
                                ({log.previousStatus || "—"} → {log.newStatus || "—"})
                              </span>
                            ) : null}
                            {log.notes && <div className="text-[11px] text-white/50">{log.notes}</div>}
                          </div>
                          <div className="text-[11px] text-white/40 font-mono">
                            {formatDate(log.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-white/45">No audit entries yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
