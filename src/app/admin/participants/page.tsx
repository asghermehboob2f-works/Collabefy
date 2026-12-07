"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { apiGet, apiPatch } from "@/lib/api-client";
import {
  Users,
  Search,
  RefreshCw,
  ExternalLink,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  Copy,
  Check,
  Save,
  X,
  History,
} from "lucide-react";

interface ParticipationRecord {
  id: string;
  campaignId: string;
  creatorId: string;
  creatorCode: string | null;
  creatorName: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  tiktokUrl: string | null;
  otherPlatform: string | null;
  otherPlatformUrl: string | null;
  additionalInfo: string | null;
  status: string;
  internalNotes: string | null;
  appliedAt: string;
  updatedAt: string;
  campaign: {
    id: string;
    title: string;
    slug: string;
    brandName: string;
    status: string;
    rewardRateCpm?: number;
  };
  creator: {
    id: string;
    email: string;
    username: string | null;
    status: string;
    creatorProfile: {
      creatorCode: string | null;
      fullName: string | null;
      displayName: string;
      handle: string;
    } | null;
  };
  activities?: Array<{
    id: string;
    action: string;
    details: string | null;
    createdAt: string;
  }>;
}

const STATUS_OPTIONS = [
  { value: "PENDING_REVIEW", label: "Pending Review" },
  { value: "APPROVED", label: "Approved" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

export default function AdminCampaignParticipantsPage() {
  const [participants, setParticipants] = useState<ParticipationRecord[]>([]);
  const [campaignsList, setCampaignsList] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selected, setSelected] = useState<ParticipationRecord | null>(null);
  const [notesInput, setNotesInput] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [flashMessage, setFlashMessage] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ success: boolean; data: Array<{ id: string; title: string }> }>("/api/v1/campaigns/admin/all")
      .then((res) => {
        if (Array.isArray(res?.data)) {
          setCampaignsList(res.data.map((c) => ({ id: c.id, title: c.title })));
        }
      })
      .catch(() => {});
  }, []);

  const fetchParticipants = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
        campaignId: campaignFilter,
        status: statusFilter,
        sortBy,
        search,
      });

      const res = await apiGet<{
        success: boolean;
        data: ParticipationRecord[];
        pagination?: { totalCount: number; totalPages: number };
      }>(`/api/v1/participations/admin/all?${params.toString()}`);

      if (res?.data) {
        setParticipants(res.data);
        setTotalCount(res.pagination?.totalCount ?? res.data.length);
        setTotalPages(res.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to fetch campaign participants:", err);
    } finally {
      setLoading(false);
    }
  }, [page, campaignFilter, statusFilter, sortBy, search]);

  useEffect(() => {
    fetchParticipants();
  }, [fetchParticipants]);

  const handleOpenDetail = async (id: string) => {
    try {
      const res = await apiGet<{ success: boolean; data: ParticipationRecord }>(`/api/v1/participations/admin/${id}`);
      if (res?.data) {
        setSelected(res.data);
        setNotesInput(res.data.internalNotes || "");
      }
    } catch (err: any) {
      alert("Failed to load participant details: " + err.message);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selected) return;
    try {
      setUpdatingStatus(true);
      const res = await apiPatch<{ success: boolean; data: ParticipationRecord }>(
        `/api/v1/participations/admin/${selected.id}/status`,
        { status: newStatus, internalNotes: notesInput }
      );
      if (res?.data) {
        setSelected((prev) => (prev ? { ...prev, status: newStatus, internalNotes: notesInput } : null));
        setParticipants((prev) =>
          prev.map((p) => (p.id === selected.id ? { ...p, status: newStatus, internalNotes: notesInput } : p))
        );
        setFlashMessage(`Participation status updated to ${newStatus.replace("_", " ")}`);
        setTimeout(() => setFlashMessage(null), 3000);
      }
    } catch (err: any) {
      alert("Failed to update status: " + err.message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const copyValue = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      APPROVED: { cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", label: "Approved" },
      ACTIVE: { cls: "bg-accent/10 text-accent border-accent/20", label: "Active" },
      COMPLETED: { cls: "bg-blue-500/10 text-blue-400 border-blue-500/20", label: "Completed" },
      REJECTED: { cls: "bg-red-500/10 text-red-400 border-red-500/20", label: "Rejected" },
      WITHDRAWN: { cls: "bg-surface-3 text-text-subtle border-border", label: "Withdrawn" },
      PENDING_REVIEW: { cls: "bg-amber-500/10 text-amber-400 border-amber-500/20", label: "Pending Review" },
    };
    const cfg = map[status] || map.PENDING_REVIEW;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cfg.cls}`}>
        {cfg.label}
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
              <Users className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text">
              Campaign Participants
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-2 text-text-subtle border border-border">
              {totalCount} Total
            </span>
          </div>
          <p className="text-xs text-text-muted mt-1 max-w-2xl">
            Website-registered creators who have joined campaigns, including their campaign-specific social media profiles and participation status.
          </p>
        </div>

        <button
          onClick={fetchParticipants}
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
            placeholder="Search Creator ID, name, email, or campaign..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-text placeholder:text-text-subtle focus:outline-none focus:border-accent"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={campaignFilter}
            onChange={(e) => {
              setCampaignFilter(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Campaigns</option>
            {campaignsList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full py-2 px-2.5 bg-surface-2 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
          >
            <option value="ALL">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st.value} value={st.value}>
                {st.label}
              </option>
            ))}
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
            <option value="newest">Newest Joined</option>
            <option value="oldest">Oldest Joined</option>
            <option value="status">By Status</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-surface-1 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-16 text-center">
            <RefreshCw className="w-6 h-6 animate-spin text-accent mx-auto mb-2" />
            <p className="text-xs font-mono text-text-subtle">Loading campaign participants...</p>
          </div>
        ) : participants.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Users className="w-8 h-8 text-text-subtle mx-auto" />
            <p className="text-sm font-medium text-text">No campaign participants found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-text-subtle font-mono text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Creator ID</th>
                  <th className="py-3 px-4 font-semibold">Creator & Email</th>
                  <th className="py-3 px-4 font-semibold">Campaign</th>
                  <th className="py-3 px-4 font-semibold">Social Links</th>
                  <th className="py-3 px-4 font-semibold">Joined At</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {participants.map((p) => {
                  const code = p.creatorCode || p.creator?.creatorProfile?.creatorCode || "—";
                  const displayName = p.creatorName || p.creator?.creatorProfile?.displayName || "Creator";
                  return (
                    <tr key={p.id} className="hover:bg-surface-2/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/20 font-semibold">
                            {code}
                          </span>
                          {code !== "—" && (
                            <button
                              onClick={() => copyValue(code, p.id)}
                              className="text-text-subtle hover:text-accent"
                              title="Copy Creator ID"
                            >
                              {copiedKey === p.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text">{displayName}</div>
                        <div className="text-[11px] font-mono text-text-subtle">{p.creator?.email}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <Link
                          href={`/campaigns/${p.campaign.slug}`}
                          target="_blank"
                          className="font-semibold text-text hover:text-accent flex items-center gap-1"
                        >
                          <span>{p.campaign.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <div className="text-[10px] font-mono text-text-subtle">ID: {p.campaign.id}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {p.instagramUrl && (
                            <a href={p.instagramUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-pink-500/10 text-pink-400 border border-pink-500/20 text-[10px] hover:underline flex items-center gap-1">
                              <span>IG</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {p.youtubeUrl && (
                            <a href={p.youtubeUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 text-[10px] hover:underline flex items-center gap-1">
                              <span>YT</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {p.tiktokUrl && (
                            <a href={p.tiktokUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] hover:underline flex items-center gap-1">
                              <span>TikTok</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {p.otherPlatformUrl && (
                            <a href={p.otherPlatformUrl} target="_blank" rel="noreferrer" className="px-2 py-0.5 rounded bg-surface-3 text-text border border-border text-[10px] hover:underline flex items-center gap-1">
                              <span>{p.otherPlatform || "Other"}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-text-subtle">
                        {new Date(p.appliedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                      </td>

                      <td className="py-3.5 px-4">{getStatusBadge(p.status)}</td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenDetail(p.id)}
                          className="px-2.5 py-1.5 rounded-md bg-accent/10 border border-accent/20 text-accent font-medium hover:bg-accent/20 transition-colors inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Manage</span>
                        </button>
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
              Page {page} of {totalPages} ({totalCount} participants)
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

      {/* Participant Detail & Status Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl bg-surface-1 border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-border bg-surface-2/70 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-accent/15 text-accent border border-accent/30 text-xs font-mono font-bold">
                    {selected.creatorCode || selected.creator?.creatorProfile?.creatorCode}
                  </span>
                  <h3 className="font-bold text-base text-text">
                    {selected.creatorName || selected.creator?.creatorProfile?.displayName}
                  </h3>
                  {getStatusBadge(selected.status)}
                </div>
                <p className="text-xs font-mono text-text-subtle mt-1">
                  Campaign: {selected.campaign.title} • {selected.creator?.email}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-text-subtle hover:text-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {flashMessage && (
              <div className="m-4 mb-0 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{flashMessage}</span>
              </div>
            )}

            <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-border bg-surface-2/40 space-y-2 font-mono">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
                    Submitted Campaign Social Links
                  </h4>
                  {selected.instagramUrl && (
                    <a href={selected.instagramUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between p-2 rounded bg-surface-1 border border-border text-accent hover:underline">
                      <span>Instagram</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {selected.youtubeUrl && (
                    <a href={selected.youtubeUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between p-2 rounded bg-surface-1 border border-border text-accent hover:underline">
                      <span>YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {selected.tiktokUrl && (
                    <a href={selected.tiktokUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between p-2 rounded bg-surface-1 border border-border text-accent hover:underline">
                      <span>TikTok</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {selected.otherPlatformUrl && (
                    <a href={selected.otherPlatformUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between p-2 rounded bg-surface-1 border border-border text-accent hover:underline">
                      <span>{selected.otherPlatform || "Other Platform"}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div className="p-4 rounded-xl border border-border bg-surface-2/40 space-y-2 font-mono">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-text-subtle">
                    Participation Metadata
                  </h4>
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <span className="text-text-subtle">Participation ID:</span>
                    <span className="text-text">{selected.id}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <span className="text-text-subtle">Campaign Status:</span>
                    <span className="text-text">{selected.campaign.status}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <span className="text-text-subtle">Joined At:</span>
                    <span className="text-text">{new Date(selected.appliedAt).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <span className="text-text-subtle">Last Updated:</span>
                    <span className="text-text">{new Date(selected.updatedAt).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {selected.additionalInfo && (
                <div className="p-4 rounded-xl border border-border bg-surface-2/20 space-y-1.5">
                  <h4 className="text-[11px] font-mono font-semibold uppercase text-text-subtle">
                    Additional Creator Notes
                  </h4>
                  <p className="text-text whitespace-pre-line">{selected.additionalInfo}</p>
                </div>
              )}

              <div className="p-4 rounded-xl border border-border bg-surface-2/60 space-y-3">
                <h4 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-text">
                  Update Participation Status
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => handleStatusChange(opt.value)}
                      disabled={updatingStatus || selected.status === opt.value}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all disabled:opacity-40 ${
                        selected.status === opt.value
                          ? "bg-accent text-accent-ink border-accent"
                          : "bg-surface-1 text-text border-border hover:border-accent"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="pt-2 space-y-2">
                  <label className="text-[11px] font-mono text-text-subtle block">
                    Internal Admin Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="Add internal review notes..."
                    className="w-full p-2.5 bg-surface-1 border border-border rounded-lg text-xs text-text focus:outline-none focus:border-accent"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={() => handleStatusChange(selected.status)}
                      disabled={updatingStatus}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent text-accent-ink text-xs font-semibold hover:opacity-95"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Notes</span>
                    </button>
                  </div>
                </div>
              </div>

              {selected.activities && selected.activities.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-text-subtle flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    <span>Participation Activity</span>
                  </h4>
                  {selected.activities.map((act) => (
                    <div key={act.id} className="p-2.5 rounded-lg border border-border bg-surface-2/40 flex items-center justify-between">
                      <span className="font-mono text-accent">{act.action}</span>
                      <span className="font-mono text-text-subtle">{new Date(act.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
