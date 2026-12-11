"use client";

import React, { useState, useEffect, useCallback } from "react";
import { apiGet, apiPost, apiDelete } from "@/lib/api-client";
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

const STATUS_STYLE: Record<string, string> = {
  WAITING_FOR_CODE: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  CODE_SENT: "bg-blue-500/10 text-blue-300 border-blue-500/30",
  BIO_CONFIRMED: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
  LINK_SENT: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-rose-500/10 text-rose-300 border-rose-500/30",
};

export default function AdminAccountSubmissionsPage() {
  const [items, setItems] = useState<AccountSubmissionItem[]>([]);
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

      const res = await apiGet<{
        success: boolean;
        stats: typeof stats;
        data: AccountSubmissionItem[];
      }>(`/api/v1/account-submissions/admin/all?${params.toString()}`);

      if (res?.success) {
        setItems(res.data || []);
        if (res.stats) setStats(res.stats);
      }
    } catch (err: any) {
      setFeedback({ type: "err", text: err?.message || "Failed to load account submissions" });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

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
            Send manual bio verification codes and final campaign links to clippers using /accountsubmission.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          No account submissions yet. Share your unlisted <code className="text-accent">/accountsubmission</code> link to begin.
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
                    <span className="text-[11px] font-mono text-white/45">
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

              {/* Current sent code / link display */}
              {(item.bioCode || item.finalLink) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-black/30 border border-white/10 rounded-lg p-3">
                  <div>
                    <span className="text-white/45 block mb-0.5">Sent Bio Code:</span>
                    <span className="font-mono text-white">{item.bioCode || "—"}</span>
                  </div>
                  <div>
                    <span className="text-white/45 block mb-0.5">Sent Final Link:</span>
                    {item.finalLink ? (
                      <a
                        href={item.finalLink}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-emerald-400 hover:underline break-all"
                      >
                        {item.finalLink}
                      </a>
                    ) : (
                      <span className="text-white/45">—</span>
                    )}
                  </div>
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
