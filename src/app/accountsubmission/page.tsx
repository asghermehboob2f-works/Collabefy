"use client";

import React, { useState, useEffect, useCallback } from "react";
import { apiGet, apiPost } from "@/lib/api-client";
import {
  Instagram,
  MessageSquare,
  Clock,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  KeyRound,
  Link2,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
} from "lucide-react";

const STORAGE_KEY = "collabefy_account_submission_token";
const DEFAULT_CAMPAIGN_NAME = "Sad Baby x Nook Nooks";

interface AccountSubmissionRecord {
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

export default function AccountSubmissionPage() {
  const [session, setSession] = useState<AccountSubmissionRecord | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [availableCampaigns, setAvailableCampaigns] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCampaign, setSelectedCampaign] = useState(DEFAULT_CAMPAIGN_NAME);

  const [instagramUrl, setInstagramUrl] = useState("");
  const [discordUsername, setDiscordUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmingBio, setConfirmingBio] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const syncTokenStorage = (token: string) => {
    if (typeof window === "undefined") return;
    localStorage.setItem(STORAGE_KEY, token);
    const url = new URL(window.location.href);
    url.searchParams.set("id", token);
    window.history.replaceState({}, "", url.toString());
  };

  const fetchSessionByToken = useCallback(async (token: string, silent = false) => {
    try {
      if (!silent) setRefreshing(true);
      const res = await apiGet<{ success: boolean; data: AccountSubmissionRecord }>(
        `/api/v1/account-submissions/session/${encodeURIComponent(token)}`
      );
      if (res?.data) {
        setSession(res.data);
        syncTokenStorage(res.data.resumeToken);
      }
    } catch (err: any) {
      if (err?.status === 404 && typeof window !== "undefined") {
        localStorage.removeItem(STORAGE_KEY);
        setSession(null);
      }
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);

  // Load selectable campaigns & resume from ?id=... or localStorage automatically
  useEffect(() => {
    apiGet<{ success: boolean; data: Array<{ id: string; name: string }> }>(
      "/api/v1/account-submissions/campaigns"
    )
      .then((res) => {
        if (res?.data && res.data.length > 0) {
          setAvailableCampaigns(res.data);
          setSelectedCampaign(res.data[0].name);
        }
      })
      .catch(() => {});

    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get("id");
    const savedToken = localStorage.getItem(STORAGE_KEY);
    const token = urlToken || savedToken;

    if (token) {
      fetchSessionByToken(token).finally(() => setInitializing(false));
    } else {
      setInitializing(false);
    }
  }, [fetchSessionByToken]);

  // Live polling while waiting for admin code or final link
  useEffect(() => {
    if (!session) return;
    if (session.status !== "WAITING_FOR_CODE" && session.status !== "BIO_CONFIRMED") return;

    const interval = setInterval(() => {
      fetchSessionByToken(session.resumeToken, true);
    }, 4000);

    return () => clearInterval(interval);
  }, [session, fetchSessionByToken]);

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiPost<{ success: boolean; data: AccountSubmissionRecord }>(
        "/api/v1/account-submissions",
        {
          instagramUrl: instagramUrl.trim(),
          discordUsername: discordUsername.trim(),
          campaignName: selectedCampaign || DEFAULT_CAMPAIGN_NAME,
        }
      );
      if (res?.data) {
        syncTokenStorage(res.data.resumeToken);
        setSession(res.data);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to submit your account details.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBio = async () => {
    if (!session) return;
    setError(null);
    setConfirmingBio(true);
    try {
      const res = await apiPost<{ success: boolean; data: AccountSubmissionRecord }>(
        `/api/v1/account-submissions/session/${encodeURIComponent(session.resumeToken)}/confirm-bio`,
        {}
      );
      if (res?.data) {
        setSession(res.data);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to confirm bio update.");
    } finally {
      setConfirmingBio(false);
    }
  };

  const handleCopy = async (text: string, type: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {}
  };

  const handleStartOver = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(STORAGE_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete("id");
      window.history.replaceState({}, "", url.toString());
    }
    setSession(null);
    setInstagramUrl("");
    setDiscordUsername("");
    setError(null);
  };

  if (initializing) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4">
        <div className="flex items-center gap-3 text-xs font-mono text-text-subtle">
          <RefreshCw className="w-4 h-4 text-accent animate-spin" />
          <span>Restoring your submission session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] py-8 sm:py-14 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Campaign Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-mono font-semibold text-accent uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{session?.campaignName || selectedCampaign || DEFAULT_CAMPAIGN_NAME}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
            Clipper Account Verification
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto">
            Submit your campaign Instagram account and Discord handle, verify your bio with the code we send, and receive your link.
          </p>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-white/10 bg-[#141518] p-5 sm:p-7 shadow-2xl space-y-6">
          {/* 3-Step Progress Indicator */}
          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
            {[
              {
                label: "1. Submit Account",
                active: !session,
                done: Boolean(session),
              },
              {
                label: "2. Verify Bio",
                active:
                  session?.status === "WAITING_FOR_CODE" ||
                  session?.status === "CODE_SENT",
                done:
                  session?.status === "BIO_CONFIRMED" ||
                  session?.status === "LINK_SENT",
              },
              {
                label: "3. Get Link",
                active:
                  session?.status === "BIO_CONFIRMED" ||
                  session?.status === "LINK_SENT",
                done: session?.status === "LINK_SENT",
              },
            ].map((step) => (
              <div
                key={step.label}
                className={`text-center py-2 px-2 rounded-lg border transition-colors ${
                  step.done
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 font-semibold"
                    : step.active
                    ? "bg-accent/15 border-accent/40 text-accent font-semibold"
                    : "bg-[#1A1C20] border-white/10 text-white/40"
                }`}
              >
                {step.label}
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-danger/40 bg-danger/10 p-3.5 flex items-start gap-2.5 text-xs text-danger">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: Initial Submission Form */}
          {!session && (
            <form onSubmit={handleSubmitForm} className="space-y-5">
              <div>
                <label className="text-[11px] font-mono text-white/50 uppercase tracking-wider block mb-1.5">
                  Select Campaign <span className="text-danger">*</span>
                </label>
                {availableCampaigns.length > 1 ? (
                  <select
                    value={selectedCampaign}
                    onChange={(e) => setSelectedCampaign(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#1A1C20] px-4 py-3 text-sm font-semibold text-white focus:border-accent focus:outline-none"
                  >
                    {availableCampaigns.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full rounded-xl border border-white/10 bg-[#1A1C20] px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      {selectedCampaign}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 border border-accent/25 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-accent">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                      ACTIVE
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle uppercase flex items-center gap-1.5 mb-1.5">
                  <Instagram className="w-3.5 h-3.5 text-accent" />
                  <span>Instagram Account URL</span>
                  <span className="text-danger">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={instagramUrl}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                  placeholder="https://www.instagram.com/your_campaign_account"
                  className="w-full rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none"
                />
                <p className="text-[11px] text-text-subtle mt-1.5">
                  Enter the Instagram profile URL you created for {selectedCampaign}.
                </p>
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle uppercase flex items-center gap-1.5 mb-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-accent" />
                  <span>Discord Username</span>
                  <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={discordUsername}
                  onChange={(e) => setDiscordUsername(e.target.value)}
                  placeholder="e.g. clipper_alex"
                  className="w-full rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-accent-ink hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                <span>{submitting ? "Submitting..." : "Submit Account for Verification"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* STEP 2: Waiting for Admin to Send Bio Code */}
          {session && session.status === "WAITING_FOR_CODE" && (
            <div className="space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-accent/10 border border-accent/30 flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7 text-accent animate-pulse" />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono text-accent uppercase tracking-wider">
                  Ref: {session.referenceCode} • Waiting for Verification Code
                </div>
                <h2 className="text-xl font-bold text-text">
                  Please wait for a few moments
                </h2>
                <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                  Our team is reviewing your submission and will send a verification code here shortly. You can safely keep this page open or return to this exact link later — your progress is saved.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#1A1C20] p-4 text-left space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-text-subtle">Discord:</span>
                  <span className="font-mono text-text">{session.discordUsername}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-text-subtle shrink-0">Instagram:</span>
                  <a
                    href={session.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-accent hover:underline truncate"
                  >
                    {session.instagramUrl}
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => fetchSessionByToken(session.resumeToken)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-2 text-xs font-semibold text-text hover:bg-surface-3 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-accent ${refreshing ? "animate-spin" : ""}`} />
                <span>{refreshing ? "Checking..." : "Check for Code"}</span>
              </button>
            </div>
          )}

          {/* STEP 3: Code Received — Paste in Instagram Bio & Confirm */}
          {session && session.status === "CODE_SENT" && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <div className="text-[11px] font-mono text-accent uppercase tracking-wider">
                    Ref: {session.referenceCode} • Step 2 of 3
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-text">
                    Add This Code to Your Instagram Bio
                  </h2>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                Copy the verification text/code below and paste it into the <strong>Bio</strong> section of your Instagram account, then click confirm.
              </p>

              <div className="rounded-xl border border-accent/40 bg-accent/5 p-4 space-y-3">
                <div className="text-[11px] font-mono uppercase text-accent font-semibold">
                  Your Bio Verification Code
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg bg-bg border border-border px-3.5 py-3">
                  <code className="text-sm sm:text-base font-mono font-bold text-text break-all select-all">
                    {session.bioCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(session.bioCode || "", "code")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink shrink-0 hover:opacity-95"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#1A1C20] p-3.5 text-xs flex items-center justify-between gap-2">
                <span className="text-text-subtle shrink-0">Target Account:</span>
                <a
                  href={session.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-accent hover:underline truncate inline-flex items-center gap-1"
                >
                  <span className="truncate">{session.instagramUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>

              <button
                type="button"
                disabled={confirmingBio}
                onClick={handleConfirmBio}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-bold text-accent-ink hover:opacity-95 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {confirmingBio ? "Confirming..." : "I've Added the Code to My Bio — Confirm"}
                </span>
              </button>
            </div>
          )}

          {/* STEP 4A: Bio Confirmed — Waiting for Final Link from Admin */}
          {session && session.status === "BIO_CONFIRMED" && (
            <div className="space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7 text-emerald-400 animate-pulse" />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                  Ref: {session.referenceCode} • Bio Confirmed
                </div>
                <h2 className="text-xl font-bold text-text">
                  Verifying Your Bio & Preparing Your Link
                </h2>
                <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                  Thanks! Our team is verifying the code in your Instagram bio. Once verified, your campaign link will appear right here automatically.
                </p>
              </div>

              <button
                type="button"
                onClick={() => fetchSessionByToken(session.resumeToken)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-2 text-xs font-semibold text-text hover:bg-surface-3 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-accent ${refreshing ? "animate-spin" : ""}`} />
                <span>{refreshing ? "Checking..." : "Refresh Status"}</span>
              </button>
            </div>
          )}

          {/* STEP 4B: Final Link Received */}
          {session && session.status === "LINK_SENT" && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                </div>
                <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                  Ref: {session.referenceCode} • Verified & Ready
                </div>
                <h2 className="text-xl font-bold text-text">
                  Your Account Is Verified!
                </h2>
                <p className="text-xs sm:text-sm text-text-muted">
                  Use the link below sent by our team for {session.campaignName}.
                </p>
              </div>

              {session.adminNote && (
                <div className="rounded-xl border border-white/10 bg-[#1A1C20] p-3.5 text-xs text-text-muted">
                  <span className="font-mono text-accent uppercase block mb-1">Note from Team:</span>
                  {session.adminNote}
                </div>
              )}

              <div className="rounded-xl border border-accent/40 bg-accent/5 p-4 space-y-3">
                <div className="text-[11px] font-mono uppercase text-accent font-semibold flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Your Campaign Link</span>
                </div>
                <div className="rounded-lg bg-bg border border-border px-3.5 py-2.5 text-xs font-mono text-text break-all">
                  {session.finalLink}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <a
                    href={session.finalLink || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-bold text-accent-ink hover:opacity-95"
                  >
                    <span>Open Link</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(session.finalLink || "", "link")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-2 px-4 py-2.5 text-xs font-semibold text-text hover:bg-surface-3"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? "Copied Link" : "Copy Link"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* REJECTED */}
          {session && session.status === "REJECTED" && (
            <div className="space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7 text-rose-400" />
              </div>
              <div className="space-y-2">
                <div className="text-xs font-mono text-rose-400 uppercase tracking-wider">
                  Ref: {session.referenceCode} • Action Required
                </div>
                <h2 className="text-xl font-bold text-text">Verification Not Approved</h2>
                {session.adminNote && (
                  <p className="text-xs sm:text-sm text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
                    {session.adminNote}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleStartOver}
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-xs font-bold text-accent-ink hover:opacity-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Submit Another Account</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
