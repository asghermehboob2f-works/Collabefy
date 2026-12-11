"use client";

import React, { useState, useEffect, useCallback } from "react";
import { apiGet, apiPost, apiPatch, apiDelete } from "@/lib/api-client";
import {
  Link2,
  Search,
  RefreshCw,
  Send,
  ExternalLink,
  Trash2,
  KeyRound,
  XCircle,
  Copy,
  Check,
  Plus,
  Edit3,
  Layers,
} from "lucide-react";

interface AccountSubmissionItem {
  id: string;
  resumeToken: string;
  referenceCode: string;
  campaignName: string;
  instagramUrl: string;
  discordUsername: string;
  status: "WAITING_FOR_CODE" | "CODE_SENT" | "BIO_CONFIRMED" | "LINK_SENT" | "REJECTED";
  bioCode?: string | null;
  codeSentAt?: string | null;
  bioConfirmedAt?: string | null;
  finalLink?: string | null;
  adminNote?: string | null;
  linkSentAt?: string | null;
  createdAt: string;
}

interface CampaignOption {
  id: string;
  name: string;
  isActive: boolean;
}

const STATUS_STYLE: Record<string, string> = {
  WAITING_FOR_CODE: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  CODE_SENT: "bg-blue-500/10 text-blue-300 border-blue-500/30",
  BIO_CONFIRMED: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
  LINK_SENT: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-rose-500/10 text-rose-300 border-rose-500/30",
};

export default function AdminAccountSubmissionsPage() {
  const [items, setItems] = useState<AccountSubmissionItem[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [campaignCounts, setCampaignCounts] = useState<Record<string, number>>({});
  const [stats, setStats] = useState({
    total: 0,
    waitingForCode: 0,
    codeSent: 0,
    bioConfirmed: 0,
    linkSent: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");

  // Campaign manager state
  const [showCampaignManager, setShowCampaignManager] = useState(false);
  const [newCampaignName, setNewCampaignName] = useState("");
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [editingCampaignName, setEditingCampaignName] = useState("");

  // Per-row input buffers
  const [codeInputs, setCodeInputs] = useState<Record<string, string>>({});
  const [linkInputs, setLinkInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (campaignFilter) params.set("campaignName", campaignFilter);

      const res = await apiGet<{
        success: boolean;
        stats: typeof stats;
        campaigns: CampaignOption[];
        campaignCounts: Record<string, number>;
        data: AccountSubmissionItem[];
      }>(`/api/v1/account-submissions/admin/all?${params.toString()}`);

      if (res?.success) {
        setItems(res.data || []);
        if (res.stats) setStats(res.stats);
        if (res.campaigns) setCampaigns(res.campaigns);
        if (res.campaignCounts) setCampaignCounts(res.campaignCounts);
      }
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to load account submissions" });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, campaignFilter]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleAddCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampaignName.trim()) return;
    try {
      setFeedback(null);
      await apiPost("/api/v1/account-submissions/admin/campaigns", {
        name: newCampaignName.trim(),
      });
      setNewCampaignName("");
      setFeedback({ type: "ok", text: "Campaign added to /accountsubmission selector." });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to add campaign" });
    }
  };

  const handleSaveCampaignRename = async (id: string) => {
    if (!editingCampaignName.trim()) return;
    try {
      setFeedback(null);
      await apiPatch(`/api/v1/account-submissions/admin/campaigns/${id}`, {
        name: editingCampaignName.trim(),
      });
      setEditingCampaignId(null);
      setEditingCampaignName("");
      setFeedback({ type: "ok", text: "Campaign name updated." });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to rename campaign" });
    }
  };

  const handleToggleCampaignActive = async (c: CampaignOption) => {
    try {
      await apiPatch(`/api/v1/account-submissions/admin/campaigns/${c.id}`, {
        isActive: !c.isActive,
      });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to update campaign" });
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      await apiDelete(`/api/v1/account-submissions/admin/campaigns/${id}`);
      if (campaignFilter) setCampaignFilter("");
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to delete campaign" });
    }
  };

  const handleSendCode = async (id: string) => {
    const bioCode = (codeInputs[id] || "").trim();
    if (!bioCode) {
      setFeedback({ type: "err", text: "Enter a verification code/text first." });
      return;
    }
    try {
      setBusyId(id);
      setFeedback(null);
      await apiPost(`/api/v1/account-submissions/admin/${id}/send-code`, { bioCode });
      setFeedback({ type: "ok", text: "Verification code sent to clipper's session." });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to send code" });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendLink = async (id: string) => {
    const finalLink = (linkInputs[id] || "").trim();
    const adminNote = (noteInputs[id] || "").trim();
    if (!finalLink) {
      setFeedback({ type: "err", text: "Enter the final link URL first." });
      return;
    }
    try {
      setBusyId(id);
      setFeedback(null);
      await apiPost(`/api/v1/account-submissions/admin/${id}/send-link`, {
        finalLink,
        adminNote: adminNote || undefined,
      });
      setFeedback({ type: "ok", text: "Final link sent to clipper!" });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to send link" });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    const adminNote = (noteInputs[id] || "").trim() || "Bio verification could not be confirmed.";
    try {
      setBusyId(id);
      setFeedback(null);
      await apiPost(`/api/v1/account-submissions/admin/${id}/reject`, { adminNote });
      setFeedback({ type: "ok", text: "Submission marked as rejected." });
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to reject" });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setBusyId(id);
      await apiDelete(`/api/v1/account-submissions/admin/${id}`);
      await fetchItems();
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to delete" });
    } finally {
      setBusyId(null);
    }
  };

  const copyShareUrl = async () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/accountsubmission`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId("base");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const totalAllCampaigns = Object.values(campaignCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent text-xs font-mono uppercase tracking-wider mb-1">
            <Link2 className="w-4 h-4" />
            Unlisted Direct-Link Flow (/accountsubmission)
          </div>
          <h1 className="text-2xl font-bold text-white">Account Submissions</h1>
          <p className="text-sm text-white/55 mt-1">
            Manage selectable campaigns, categorize submissions, and send bio verification codes &amp; links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCampaignManager((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition"
          >
            <Layers className="w-3.5 h-3.5 text-accent" />
            <span>Manage Campaigns ({campaigns.length})</span>
          </button>
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent/15 hover:bg-accent/25 border border-accent/30 text-xs font-semibold text-accent transition"
          >
            {copiedId === "base" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedId === "base" ? "Copied /accountsubmission" : "Copy Form Link"}</span>
          </button>
          <button
            onClick={fetchItems}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Manage Selectable Campaigns Drawer */}
      {showCampaignManager && (
        <div className="rounded-xl bg-[#0D1117] border border-accent/30 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              Editable Campaigns for /accountsubmission
            </h2>
          </div>
          <form onSubmit={handleAddCampaign} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newCampaignName}
              onChange={(e) => setNewCampaignName(e.target.value)}
              placeholder="Add new campaign name (e.g. Summer Drop Campaign)..."
              className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Campaign</span>
            </button>
          </form>

          <div className="divide-y divide-white/10">
            {campaigns.map((c) => (
              <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                {editingCampaignId === c.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={editingCampaignName}
                      onChange={(e) => setEditingCampaignName(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded bg-black/60 border border-accent/40 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveCampaignRename(c.id)}
                      className="px-3 py-1.5 rounded bg-accent text-black font-bold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCampaignId(null)}
                      className="px-2.5 py-1.5 rounded bg-white/10 text-white"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{c.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                          c.isActive
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-white/10 text-white/45"
                        }`}
                      >
                        {c.isActive ? "ACTIVE" : "HIDDEN"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCampaignId(c.id);
                          setEditingCampaignName(c.name);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-white/80"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCampaignActive(c)}
                        className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-white/80"
                      >
                        {c.isActive ? "Hide" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCampaign(c.id)}
                        className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Campaign Categorization Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCampaignFilter("")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
            campaignFilter === ""
              ? "bg-accent text-black border-accent"
              : "bg-[#0D1117] text-white/70 border-white/10 hover:text-white"
          }`}
        >
          All Campaigns ({totalAllCampaigns})
        </button>
        {campaigns.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCampaignFilter(c.name)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
              campaignFilter === c.name
                ? "bg-accent text-black border-accent"
                : "bg-[#0D1117] text-white/70 border-white/10 hover:text-white"
            }`}
          >
            {c.name} ({campaignCounts[c.name] || 0})
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total", value: stats.total, color: "text-white" },
          { label: "Waiting For Code", value: stats.waitingForCode, color: "text-amber-400" },
          { label: "Code Sent", value: stats.codeSent, color: "text-blue-400" },
          { label: "Bio Confirmed", value: stats.bioConfirmed, color: "text-cyan-400" },
          { label: "Link Sent", value: stats.linkSent, color: "text-emerald-400" },
          { label: "Rejected", value: stats.rejected, color: "text-rose-400" },
        ].map((c) => (
          <div key={c.label} className="rounded-xl bg-[#0D1117] border border-white/10 p-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-white/45">
              {c.label}
            </div>
            <div className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl bg-[#0D1117] border border-white/10 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Discord username, Instagram URL, Ref ID..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-accent/50"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-accent/50"
        >
          <option value="">All Statuses</option>
          <option value="WAITING_FOR_CODE">Waiting For Code</option>
          <option value="CODE_SENT">Code Sent</option>
          <option value="BIO_CONFIRMED">Bio Confirmed (Ready for Link)</option>
          <option value="LINK_SENT">Link Sent</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Submission Cards */}
      {loading ? (
        <div className="p-12 text-center text-white/50 text-sm">Loading submissions...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl bg-[#0D1117] border border-white/10 p-12 text-center text-white/45 text-sm">
          No account submissions found for this view.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-[#0D1117] border border-white/10 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-accent">
                      {item.referenceCode}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {item.discordUsername}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        STATUS_STYLE[item.status] || STATUS_STYLE.WAITING_FOR_CODE
                      }`}
                    >
                      {item.status.replace(/_/g, " ")}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] font-mono text-white/70">
                      {item.campaignName}
                    </span>
                  </div>
                  <div className="text-xs text-white/60 flex flex-wrap items-center gap-3">
                    <a
                      href={item.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline inline-flex items-center gap-1 font-mono break-all"
                    >
                      <span>{item.instagramUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <span className="text-white/40">
                      Submitted {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                  className="self-start sm:self-center inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              {/* Sent Bio Code (only shown when sent) */}
              {item.bioCode && (
                <div className="text-xs bg-black/30 border border-white/10 rounded-lg p-3">
                  <span className="text-white/45 block mb-0.5">Sent Bio Code:</span>
                  <span className="font-mono text-white break-words">{item.bioCode}</span>
                </div>
              )}

              {/* Admin Action Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                {/* 1. Send Bio Code */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={codeInputs[item.id] ?? item.bioCode ?? ""}
                    onChange={(e) =>
                      setCodeInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Enter bio code/text (e.g. CLBFY-8492)..."
                    className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleSendCode(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 text-blue-200 text-xs font-semibold shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Send Bio Code</span>
                  </button>
                </div>

                {/* 2. Send Final Link */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={linkInputs[item.id] ?? item.finalLink ?? ""}
                    onChange={(e) =>
                      setLinkInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Enter final link URL (https://...)..."
                    className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleSendLink(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold hover:bg-emerald-400 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Link</span>
                  </button>
                </div>
              </div>

              {/* Optional Note / Reject */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={noteInputs[item.id] ?? item.adminNote ?? ""}
                  onChange={(e) =>
                    setNoteInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  placeholder="Optional note for clipper (or rejection reason)..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleReject(item.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold shrink-0"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
