"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import { PlatformType } from "@/types";
import { PlatformIcon } from "./PlatformIcons";
import {
  UserPlus,
  CheckCircle2,
  X,
  AlertCircle,
  Globe,
  Send,
  Layers,
} from "lucide-react";

interface CampaignJoinModalProps {
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  platforms: PlatformType[];
}

export function CampaignJoinModal({
  campaignId,
  campaignSlug,
  campaignTitle,
  platforms,
}: CampaignJoinModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [checking, setChecking] = useState(true);
  const [isJoined, setIsJoined] = useState(false);
  const [participationStatus, setParticipationStatus] = useState<string | null>(null);

  const [creatorCode, setCreatorCode] = useState("");
  const [email, setEmail] = useState("");
  const [creatorName, setCreatorName] = useState("");

  const [instagramUrl, setInstagramUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [tiktokUrl, setTiktokUrl] = useState("");
  const [otherPlatform, setOtherPlatform] = useState("");
  const [otherPlatformUrl, setOtherPlatformUrl] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const loadAuthAndStatus = async () => {
    try {
      setChecking(true);
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("collabefy_token") || localStorage.getItem("collabefy_admin_token")
          : null;

      if (!token) {
        setIsJoined(false);
        setChecking(false);
        return;
      }

      const [meRes, checkRes] = await Promise.all([
        apiGet<{ success: boolean; data: { user: any } }>("/api/v1/auth/me").catch(() => null),
        apiGet<{ success: boolean; data: { joined: boolean; participation: any } }>(
          `/api/v1/participations/check/${campaignId}`
        ).catch(() => null),
      ]);

      if (meRes?.data?.user) {
        const u = meRes.data.user;
        setEmail(u.email || "");
        setCreatorCode(u.creatorProfile?.creatorCode || "");
        setCreatorName(u.creatorProfile?.displayName || u.username || u.email?.split("@")[0] || "");
      }

      if (checkRes?.data?.joined) {
        setIsJoined(true);
        setParticipationStatus(checkRes.data.participation?.status || "PENDING_REVIEW");
      } else {
        setIsJoined(false);
        setParticipationStatus(null);
      }
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    loadAuthAndStatus();
  }, [campaignId]);

  const handleJoinClick = async () => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("collabefy_token") || localStorage.getItem("collabefy_admin_token")
        : null;

    if (!token) {
      router.push(`/login?redirect=${encodeURIComponent(`/campaigns/${campaignSlug}`)}`);
      return;
    }

    // Verify token is still valid via /auth/me
    const meRes = await apiGet<{ success: boolean; data: { user: any } }>("/api/v1/auth/me").catch(() => null);
    if (!meRes?.data?.user) {
      router.push(`/login?redirect=${encodeURIComponent(`/campaigns/${campaignSlug}`)}`);
      return;
    }

    const u = meRes.data.user;
    setEmail(u.email || "");
    setCreatorCode(u.creatorProfile?.creatorCode || "");
    setCreatorName(u.creatorProfile?.displayName || u.username || u.email?.split("@")[0] || "");
    setError(null);
    setSuccess(false);
    setIsOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const hasAnyLink =
      Boolean(instagramUrl.trim()) ||
      Boolean(youtubeUrl.trim()) ||
      Boolean(tiktokUrl.trim()) ||
      Boolean(otherPlatformUrl.trim());

    if (!hasAnyLink) {
      setError("Please provide at least one social media profile URL for this campaign.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiPost<{ success: boolean; data: any }>("/api/v1/participations/join", {
        campaignId,
        creatorName: creatorName.trim(),
        instagramUrl: instagramUrl.trim(),
        youtubeUrl: youtubeUrl.trim(),
        tiktokUrl: tiktokUrl.trim(),
        otherPlatform: otherPlatform.trim(),
        otherPlatformUrl: otherPlatformUrl.trim(),
        additionalInfo: additionalInfo.trim(),
      });

      if (res?.success) {
        setSuccess(true);
        setIsJoined(true);
        setParticipationStatus(res.data?.status || "PENDING_REVIEW");
      }
    } catch (err: any) {
      setError(err.message || "Failed to join campaign. Please verify your links and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isJoined) {
    return (
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>Already Joined</span>
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-1 border border-border text-text-subtle">
            {(participationStatus || "PENDING_REVIEW").replace("_", " ")}
          </span>
        </div>
        <Link
          href="/profile"
          className="w-full flex items-center justify-center gap-1.5 rounded-md border border-border bg-surface-1 px-3 py-2 text-xs font-medium text-text hover:bg-surface-2 transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-accent" />
          <span>Manage in My Campaigns</span>
        </Link>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleJoinClick}
        disabled={checking}
        className="w-full flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-ink hover:opacity-95 transition-all shadow-sm disabled:opacity-60"
      >
        <UserPlus className="w-4 h-4" />
        <span>Join Campaign</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-xl border border-border bg-surface-1 p-6 shadow-2xl space-y-5 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-mono font-medium text-accent uppercase">
                  Campaign Participation
                </span>
                <h3 className="text-lg font-semibold text-text mt-0.5">
                  Join: {campaignTitle}
                </h3>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1.5 text-text-subtle hover:text-text hover:bg-surface-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {success ? (
              <div className="rounded-lg border border-emerald-500/30 bg-surface-2 p-6 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-base font-semibold text-text">You Have Joined This Campaign</h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  Your campaign-specific social media links have been recorded under Creator ID{" "}
                  <span className="font-mono text-accent font-semibold">{creatorCode}</span>. You can view and manage your participation in My Campaigns.
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <Link
                    href="/profile"
                    className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:opacity-95"
                  >
                    Go to My Campaigns
                  </Link>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="rounded-md border border-border bg-surface-1 px-4 py-2 text-xs font-medium text-text hover:bg-surface-3"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-md border border-danger/40 bg-danger/10 p-3 flex items-start gap-2 text-xs text-danger">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Read-only Creator & Campaign Identity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg border border-border bg-surface-2/60 text-xs font-mono">
                  <div>
                    <span className="text-text-subtle block text-[10px]">CREATOR ID</span>
                    <span className="text-accent font-bold">{creatorCode || "Assigned on join"}</span>
                  </div>
                  <div>
                    <span className="text-text-subtle block text-[10px]">ACCOUNT EMAIL</span>
                    <span className="text-text truncate block">{email}</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1">
                    Creator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-text focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="pt-2 border-t border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold uppercase text-text">
                      Campaign Social Media Accounts
                    </span>
                    <span className="text-[11px] font-mono text-accent">At least 1 required</span>
                  </div>
                  <p className="text-[11px] text-text-subtle">
                    Submit the specific social media profiles you will use for this campaign. Accepted platforms:{" "}
                    {platforms.map((p) => p.replace("_", " ")).join(", ")}.
                  </p>

                  <div>
                    <label className="text-xs font-mono text-text-muted flex items-center gap-1.5 mb-1">
                      <PlatformIcon platform="instagram" className="w-3.5 h-3.5 text-accent" />
                      <span>Instagram Profile URL</span>
                    </label>
                    <input
                      type="url"
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      placeholder="https://instagram.com/yourhandle"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-mono text-text-muted flex items-center gap-1.5 mb-1">
                      <PlatformIcon platform="youtube_shorts" className="w-3.5 h-3.5 text-danger" />
                      <span>YouTube Channel URL</span>
                    </label>
                    <input
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://youtube.com/@yourchannel"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-mono text-text-muted flex items-center gap-1.5 mb-1">
                      <PlatformIcon platform="tiktok" className="w-3.5 h-3.5 text-text" />
                      <span>TikTok Profile URL</span>
                    </label>
                    <input
                      type="url"
                      value={tiktokUrl}
                      onChange={(e) => setTiktokUrl(e.target.value)}
                      placeholder="https://tiktok.com/@yourhandle"
                      className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-mono text-text-muted flex items-center gap-1.5 mb-1">
                        <Globe className="w-3.5 h-3.5 text-text-subtle" />
                        <span>Other Platform</span>
                      </label>
                      <input
                        type="text"
                        value={otherPlatform}
                        onChange={(e) => setOtherPlatform(e.target.value)}
                        placeholder="e.g. X, Twitch"
                        className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-text focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-mono text-text-muted block mb-1">
                        Profile URL
                      </label>
                      <input
                        type="url"
                        value={otherPlatformUrl}
                        onChange={(e) => setOtherPlatformUrl(e.target.value)}
                        placeholder="https://x.com/yourhandle"
                        className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1">
                    Additional Information (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={additionalInfo}
                    onChange={(e) => setAdditionalInfo(e.target.value)}
                    placeholder="Notes about your content plan or audience..."
                    className="w-full rounded-md border border-border bg-surface-2 p-2.5 text-xs text-text focus:border-accent focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Joining Campaign..." : "Confirm & Join Campaign"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
