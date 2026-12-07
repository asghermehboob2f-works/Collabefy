"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { apiGet, apiPatch } from "@/lib/api-client";
import {
  Globe,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Copy,
  Check,
  ShieldAlert,
  UserCheck,
  UserX,
  ExternalLink,
  Layers,
  History,
  X,
} from "lucide-react";

interface WebsiteSignupCreator {
  id: string;
  email: string;
  username: string | null;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION" | string;
  isEmailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  creatorProfile: {
    id: string;
    creatorCode: string | null;
    fullName: string | null;
    displayName: string;
    handle: string;
    isVerified: boolean;
    bio?: string | null;
  } | null;
  _count?: {
    submissions: number;
    applications: number;
  };
}

interface CreatorDetail extends WebsiteSignupCreator {
  applications: Array<{
    id: string;
    campaignId: string;
    status: string;
    instagramUrl: string | null;
    youtubeUrl: string | null;
    tiktokUrl: string | null;
    otherPlatform: string | null;
    otherPlatformUrl: string | null;
    additionalInfo: string | null;
    appliedAt: string;
    campaign: {
      id: string;
      title: string;
      slug: string;
      brandName: string;
      status: string;
    };
  }>;
  accountActivities: Array<{
    id: string;
    action: string;
    details: string | null;
    createdAt: string;
  }>;
}

export default function AdminWebsiteSignupsPage() {
  const [creators, setCreators] = useState<WebsiteSignupCreator[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [participationFilter, setParticipationFilter] = useState("ALL");
  const [dateRange, setDateRange] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedCreator, setSelectedCreator] = useState<CreatorDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"profile" | "campaigns" | "activity">("profile");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchSignups = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
        status: statusFilter,
        participation: participationFilter,
        dateRange,
        sortBy,
        search,
      });

      const res = await apiGet<{
        success: boolean;
        data: WebsiteSignupCreator[];
        pagination?: { totalCount: number; totalPages: number };
      }>(`/api/v1/creators/admin/all?${params.toString()}`);

      if (res?.data) {
        setCreators(res.data);
        setTotalCount(res.pagination?.totalCount ?? res.data.length);
        setTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to fetch Website Signups:", err);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, participationFilter, dateRange, sortBy, search]);

  useEffect(() => {
    fetchSignups();
  }, [fetchSignups]);

  const handleOpenDetail = async (id: string, tab: "profile" | "campaigns" | "activity" = "profile") => {
    try {
      setDetailLoading(true);
      setDetailTab(tab);
      const res = await apiGet<{ success: boolean; data: CreatorDetail }>(`/api/v1/creators/admin/${id}`);
      if (res?.data) {
        setSelectedCreator(res.data);
      }
    } catch (err: any) {
      alert("Failed to load creator details: " + err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStatusToggle = async (creator: WebsiteSignupCreator) => {
    const nextStatus = creator.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    try {
      setUpdatingId(creator.id);
      await apiPatch(`/api/v1/creators/admin/${creator.id}/status`, { status: nextStatus });
      setCreators((prev) =>
        prev.map((c) => (c.id === creator.id ? { ...c, status: nextStatus } : c))
      );
      if (selectedCreator?.id === creator.id) {
        setSelectedCreator((prev) => (prev ? { ...prev, status: nextStatus } : null));
      }
    } catch (err: any) {
      alert("Failed to update status: " + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const copyCode = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getStatusBadge = (status: string) => {
    if (status === "SUSPENDED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
          <XCircle className="w-3 h-3" />
          Suspended
        </span>
      );
    }
    if (status === "PENDING_VERIFICATION") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <Clock className="w-3 h-3" />
          Pending Verification
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <CheckCircle2 className="w-3 h-3" />
        Active
      </span>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/80 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-md bg-accent/10 text-accent border border-accent/30">
              <Globe className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text">
              Website Signups
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-2 text-text-subtle border border-border">
              {totalCount} Registered
            </span>
          </div>
          <p className="text-xs text-text-muted mt-1 max-w-2xl">
            Central registry of all creators who created an account directly on Collabefy, with permanent Creator IDs, login tracking, and campaign participation history.
          </p>
        </div>

        <button
          onClick={fetchSignups}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-2 border border-border text-xs font-mono text-text hover:bg-surface-3 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-accent" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-surface-1 p-3.5 rounded-xl border border-border">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" />
          <input
            type="text"
            placeholder="Search Creator ID (CLB-...), name, or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text placeholder:text-text-subtle focus:outline-none focus:border-accent"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={participationFilter}
            onChange={(e) => {
              setParticipationFilter(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Participation</option>
            <option value="JOINED">Joined Campaigns</option>
            <option value="NOT_JOINED">No Campaigns Yet</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Dates</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="newest">Newest Signups</option>
            <option value="oldest">Oldest Signups</option>
            <option value="lastLogin">Recent Login</option>
            <option value="campaigns">Most Campaigns</option>
          </select>
        </div>
      </div>

      {/* Signups Table */}
      <div className="rounded-xl border border-border bg-surface-1 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-16 text-center">
            <RefreshCw className="w-6 h-6 animate-spin text-accent mx-auto mb-2" />
            <p className="text-xs font-mono text-text-subtle">Loading registered creators...</p>
          </div>
        ) : creators.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Globe className="w-8 h-8 text-text-subtle mx-auto" />
            <p className="text-sm font-medium text-text">No website signups match your filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-text-subtle font-mono text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Creator ID</th>
                  <th className="py-3 px-4 font-semibold">Full Name / Creator Name</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">Registered</th>
                  <th className="py-3 px-4 font-semibold">Last Login</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-center">Campaigns</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {creators.map((c) => {
                  const code = c.creatorProfile?.creatorCode || "Pending";
                  return (
                    <tr key={c.id} className="hover:bg-surface-2/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/20 font-semibold">
                            {code}
                          </span>
                          {c.creatorProfile?.creatorCode && (
                            <button
                              onClick={() => copyCode(code, c.id)}
                              className="text-text-subtle hover:text-accent"
                              title="Copy Creator ID"
                            >
                              {copiedId === c.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text">
                          {c.creatorProfile?.fullName || c.creatorProfile?.displayName || "—"}
                        </div>
                        <div className="text-[11px] text-text-subtle font-mono">
                          {c.creatorProfile?.displayName || c.username || "—"} (@{c.creatorProfile?.handle || c.username || "creator"})
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-text-muted">{c.email}</td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-text-subtle">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-text-subtle">
                        {c.lastLoginAt ? new Date(c.lastLoginAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "Never"}
                      </td>

                      <td className="py-3.5 px-4">{getStatusBadge(c.status)}</td>

                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleOpenDetail(c.id, "campaigns")}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-2 border border-border text-text font-mono hover:border-accent hover:text-accent transition-colors"
                          title="View Joined Campaigns"
                        >
                          <Layers className="w-3 h-3" />
                          <span>{c._count?.applications ?? 0}</span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenDetail(c.id, "profile")}
                            className="px-2.5 py-1.5 rounded-md bg-accent/10 border border-accent/20 text-accent font-medium hover:bg-accent/20 transition-colors flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                          <button
                            onClick={() => handleStatusToggle(c)}
                            disabled={updatingId === c.id}
                            className={`p-1.5 rounded-md border transition-colors ${
                              c.status === "SUSPENDED"
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20"
                                : "bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20"
                            }`}
                            title={c.status === "SUSPENDED" ? "Reactivate Account" : "Suspend Account"}
                          >
                            {c.status === "SUSPENDED" ? (
                              <UserCheck className="w-3.5 h-3.5" />
                            ) : (
                              <UserX className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="p-3.5 border-t border-border bg-surface-2/40 flex items-center justify-between text-xs">
            <span className="text-text-subtle font-mono">
              Page {page} of {totalPages} ({totalCount} creators)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded bg-surface-2 border border-border text-text disabled:opacity-50"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded bg-surface-2 border border-border text-text disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Creator Details Modal */}
      {(selectedCreator || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-4xl bg-surface-1 border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-border bg-surface-2/70 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-accent/15 text-accent border border-accent/30 text-xs font-mono font-bold">
                    {selectedCreator?.creatorProfile?.creatorCode || "Loading..."}
                  </span>
                  <h3 className="font-bold text-base text-text">
                    {selectedCreator?.creatorProfile?.fullName || selectedCreator?.creatorProfile?.displayName}
                  </h3>
                  {selectedCreator && getStatusBadge(selectedCreator.status)}
                </div>
                <p className="text-xs font-mono text-text-subtle mt-1">
                  {selectedCreator?.email} • @{selectedCreator?.creatorProfile?.handle}
                </p>
              </div>
              <button
                onClick={() => setSelectedCreator(null)}
                className="p-1.5 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-text-subtle hover:text-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading && !selectedCreator ? (
              <div className="p-12 text-center">
                <RefreshCw className="w-6 h-6 animate-spin text-accent mx-auto" />
              </div>
            ) : selectedCreator && (
              <>
                <div className="flex items-center gap-2 px-5 py-2.5 border-b border-border bg-surface-2/30 text-xs">
                  <button
                    onClick={() => setDetailTab("profile")}
                    className={`px-3 py-1.5 rounded-md font-medium ${
                      detailTab === "profile"
                        ? "bg-accent/10 text-accent font-semibold border border-accent/20"
                        : "text-text-muted hover:text-text"
                    }`}
                  >
                    Account Profile
                  </button>
                  <button
                    onClick={() => setDetailTab("campaigns")}
                    className={`px-3 py-1.5 rounded-md font-medium ${
                      detailTab === "campaigns"
                        ? "bg-accent/10 text-accent font-semibold border border-accent/20"
                        : "text-text-muted hover:text-text"
                    }`}
                  >
                    Joined Campaigns ({selectedCreator.applications?.length || 0})
                  </button>
                  <button
                    onClick={() => setDetailTab("activity")}
                    className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${
                      detailTab === "activity"
                        ? "bg-accent/10 text-accent font-semibold border border-accent/20"
                        : "text-text-muted hover:text-text"
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Activity Log</span>
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
                  {detailTab === "profile" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-border bg-surface-2/40 space-y-2.5 font-mono">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
                          Creator Identity
                        </h4>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Creator ID:</span>
                          <span className="text-accent font-bold">{selectedCreator.creatorProfile?.creatorCode}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Full Name:</span>
                          <span className="text-text">{selectedCreator.creatorProfile?.fullName || "—"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Creator Name:</span>
                          <span className="text-text">{selectedCreator.creatorProfile?.displayName}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Email:</span>
                          <span className="text-text">{selectedCreator.email}</span>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl border border-border bg-surface-2/40 space-y-2.5 font-mono">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
                          Account & Security Metadata
                        </h4>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Account Status:</span>
                          <span className="text-text font-semibold">{selectedCreator.status}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Registered:</span>
                          <span className="text-text">{new Date(selectedCreator.createdAt).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Last Login:</span>
                          <span className="text-text">
                            {selectedCreator.lastLoginAt ? new Date(selectedCreator.lastLoginAt).toLocaleString() : "Never"}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-border/50">
                          <span className="text-text-subtle">Total Campaigns Joined:</span>
                          <span className="text-accent font-bold">{selectedCreator.applications?.length || 0}</span>
                        </div>
                      </div>

                      <div className="md:col-span-2 flex items-center justify-between p-4 rounded-xl border border-border bg-surface-2/60">
                        <div className="flex items-center gap-2 text-text-muted">
                          <ShieldAlert className="w-4 h-4 text-accent" />
                          <span>Administrative Account Control</span>
                        </div>
                        <button
                          onClick={() => handleStatusToggle(selectedCreator)}
                          disabled={updatingId === selectedCreator.id}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            selectedCreator.status === "SUSPENDED"
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20"
                              : "bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20"
                          }`}
                        >
                          {selectedCreator.status === "SUSPENDED" ? "Reactivate Account" : "Suspend Account"}
                        </button>
                      </div>
                    </div>
                  )}

                  {detailTab === "campaigns" && (
                    <div className="space-y-3">
                      {!selectedCreator.applications || selectedCreator.applications.length === 0 ? (
                        <p className="text-center py-8 text-text-subtle">This creator has not joined any campaigns yet.</p>
                      ) : (
                        selectedCreator.applications.map((app) => (
                          <div key={app.id} className="p-4 rounded-xl border border-border bg-surface-2/40 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div>
                                <Link
                                  href={`/campaigns/${app.campaign.slug}`}
                                  target="_blank"
                                  className="font-bold text-sm text-text hover:text-accent flex items-center gap-1"
                                >
                                  <span>{app.campaign.title}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                                <span className="text-[11px] font-mono text-text-subtle">
                                  Joined {new Date(app.appliedAt).toLocaleString()} • Brand: {app.campaign.brandName}
                                </span>
                              </div>
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-accent/10 text-accent border border-accent/20">
                                {app.status}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-2 pt-1">
                              {app.instagramUrl && (
                                <a href={app.instagramUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded bg-pink-500/10 text-pink-400 border border-pink-500/20 hover:underline flex items-center gap-1">
                                  <span>Instagram: {app.instagramUrl}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {app.youtubeUrl && (
                                <a href={app.youtubeUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded bg-red-500/10 text-red-400 border border-red-500/20 hover:underline flex items-center gap-1">
                                  <span>YouTube: {app.youtubeUrl}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {app.tiktokUrl && (
                                <a href={app.tiktokUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:underline flex items-center gap-1">
                                  <span>TikTok: {app.tiktokUrl}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {app.otherPlatformUrl && (
                                <a href={app.otherPlatformUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded bg-surface-3 text-text border border-border hover:underline flex items-center gap-1">
                                  <span>{app.otherPlatform || "Other"}: {app.otherPlatformUrl}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {detailTab === "activity" && (
                    <div className="space-y-2">
                      {!selectedCreator.accountActivities || selectedCreator.accountActivities.length === 0 ? (
                        <p className="text-center py-8 text-text-subtle">No recorded account activity yet.</p>
                      ) : (
                        selectedCreator.accountActivities.map((act) => (
                          <div key={act.id} className="p-3 rounded-lg border border-border bg-surface-2/40 flex items-center justify-between">
                            <div>
                              <span className="font-mono font-semibold text-accent">{act.action}</span>
                              {act.details && (
                                <p className="text-[11px] font-mono text-text-subtle mt-0.5 truncate max-w-xl">
                                  {act.details}
                                </p>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-text-subtle shrink-0">
                              {new Date(act.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
