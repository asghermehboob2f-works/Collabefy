"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api-client";
import { PlatformType } from "@/types";
import { LockedCampaignScreen } from "./LockedCampaignScreen";
import { ClipperOnboardingModal } from "../clipper-onboarding/ClipperOnboardingModal";
import { CampaignApplyModal } from "../CampaignApplyModal";
import { JoinCampaignModal } from "./JoinCampaignModal";
import {
  UserPlus,
  Link2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Layers,
  LogIn,
} from "lucide-react";

interface CampaignAccessControlsProps {
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  rewardRate: number;
  platforms: PlatformType[];
}

export function CampaignAccessControls({
  campaignId,
  campaignSlug,
  campaignTitle,
  rewardRate,
  platforms,
}: CampaignAccessControlsProps) {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [application, setApplication] = useState<any | null>(null);
  const [membership, setMembership] = useState<any | null>(null);
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [joiningMembership, setJoiningMembership] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchAccessState = useCallback(async () => {
    try {
      setLoading(true);
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("collabefy_token")
          : null;

      if (!token) {
        setApplication(null);
        setMembership(null);
        setLoading(false);
        return;
      }

      const res = await apiGet<{
        success: boolean;
        data: { application: any; membership: any };
      }>(`/api/v1/campaigns/${campaignId}/clipper-application`).catch((err: any) => {
        if (err?.status === 401 && typeof window !== "undefined") {
          localStorage.removeItem("collabefy_token");
        }
        return null;
      });

      if (res?.data) {
        setApplication(res.data.application);
        setMembership(res.data.membership);
      }
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    fetchAccessState();
  }, [fetchAccessState]);

  // If redirected back from /login?redirect=/campaigns/<slug>?action=link-account
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") === "link-account") {
      const token = localStorage.getItem("collabefy_token");
      if (token) {
        setOnboardingOpen(true);
      }
    }
  }, []);

  const requireAuthOrRedirect = (intendedAction: string): boolean => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("collabefy_token")
        : null;
    if (!token) {
      const redirectUrl = `/campaigns/${campaignSlug}?action=${intendedAction}`;
      router.push(`/register?redirect=${encodeURIComponent(redirectUrl)}`);
      return false;
    }
    return true;
  };

  const handleLinkAccountClick = () => {
    setActionError(null);
    if (!requireAuthOrRedirect("link-account")) return;
    setLockedModalOpen(false);
    setOnboardingOpen(true);
  };

  const handleJoinCampaignClick = async () => {
    setActionError(null);
    // Strict rule: Website Account Creation -> Social Media Account Linking -> Campaign Joining
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("collabefy_token")
        : null;
    if (!token) {
      // Show the new professional join modal instead of redirecting
      setJoinModalOpen(true);
      return;
    }

    const appStatus = application?.applicationStatus;

    // 1. Not linked or incomplete -> show Locked Screen
    if (!application || appStatus === "NOT_STARTED" || appStatus === "INCOMPLETE" || appStatus === "WITHDRAWN") {
      setLockedModalOpen(true);
      return;
    }

    // 2. Additional info required -> allow editing onboarding
    if (appStatus === "ADDITIONAL_INFO_REQUIRED") {
      setOnboardingOpen(true);
      return;
    }

    // 3. Pending / Under Review -> show confirmation/ticket modal (never allow joining)
    if (["SUBMITTED", "VERIFICATION_PENDING", "UNDER_REVIEW"].includes(appStatus)) {
      setOnboardingOpen(true);
      return;
    }

    // 4. Rejected -> block joining
    if (appStatus === "REJECTED") {
      setActionError(
        application.rejectionReason || "Your Clipper application was rejected for this campaign."
      );
      return;
    }

    // 5. Approved -> explicitly create CampaignMembership via backend and redirect to Clipper Dashboard
    if (appStatus === "APPROVED") {
      if (!requireAuthOrRedirect("join-campaign")) return;
      try {
        setJoiningMembership(true);
        const res = await apiPost<{ success: boolean; data: any }>(
          `/api/v1/campaigns/${campaignId}/join-membership`
        );
        if (res?.data) {
          setMembership(res.data);
          router.push("/profile");
        }
      } catch (err: any) {
        setActionError(err.message || "Unable to join campaign.");
      } finally {
        setJoiningMembership(false);
      }
    }
  };

  const appStatus = application?.applicationStatus;
  const isActiveMember = membership && membership.membershipStatus === "ACTIVE";

  return (
    <div className="space-y-2.5">
      {actionError && (
        <div className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Status Banner when Application exists */}
      {application && !isActiveMember && (
        <div className="rounded-lg border border-border bg-surface-2/80 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-mono text-text-subtle">Application {application.referenceCode}</span>
            <span
              className={`font-mono font-semibold text-[11px] px-2 py-0.5 rounded border ${
                appStatus === "APPROVED"
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : appStatus === "REJECTED"
                  ? "bg-red-500/10 text-red-400 border-red-500/30"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
              }`}
            >
              {appStatus?.replace(/_/g, " ")}
            </span>
          </div>
          {appStatus === "REJECTED" && application.rejectionReason && (
            <p className="text-[11px] text-red-400">{application.rejectionReason}</p>
          )}
          {appStatus === "ADDITIONAL_INFO_REQUIRED" && application.moderatorNotes && (
            <p className="text-[11px] text-amber-300">{application.moderatorNotes}</p>
          )}
        </div>
      )}

      {isActiveMember ? (
        <>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>Campaign Joined</span>
            </span>
            <Link href="/profile" className="font-mono text-accent hover:underline flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              <span>Clipper Dashboard</span>
            </Link>
          </div>
          <CampaignApplyModal
            campaignId={campaignId}
            campaignTitle={campaignTitle}
            rewardRate={rewardRate}
            platforms={platforms}
          />
        </>
      ) : (
        <>
          {/* Primary Button: Join Campaign */}
          <button
            type="button"
            disabled={loading || joiningMembership || appStatus === "REJECTED"}
            onClick={handleJoinCampaignClick}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-ink hover:opacity-95 transition-all shadow-sm disabled:opacity-50"
          >
            {appStatus === "REJECTED" ? (
              <>
                <XCircle className="w-4 h-4" />
                <span>Application Rejected</span>
              </>
            ) : ["SUBMITTED", "VERIFICATION_PENDING", "UNDER_REVIEW"].includes(appStatus) ? (
              <>
                <Clock className="w-4 h-4" />
                <span>Application Under Review</span>
              </>
            ) : appStatus === "APPROVED" ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{joiningMembership ? "Joining Campaign..." : "Join Campaign (Approved)"}</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Join Campaign</span>
              </>
            )}
          </button>

          {/* Secondary Button: Link Account */}
          <button
            type="button"
            onClick={handleLinkAccountClick}
            className="w-full flex items-center justify-center gap-2 rounded-md border border-border bg-surface-2 px-4 py-2.5 text-xs font-semibold text-text hover:bg-surface-3 transition-colors"
          >
            <Link2 className="w-3.5 h-3.5 text-accent" />
            <span>
              {appStatus === "ADDITIONAL_INFO_REQUIRED"
                ? "Update Linked Account"
                : ["SUBMITTED", "VERIFICATION_PENDING", "UNDER_REVIEW"].includes(appStatus)
                ? "View Application & Discord Ticket"
                : "Link Account"}
            </span>
          </button>
        </>
      )}

      {/* Locked Screen Modal */}
      <LockedCampaignScreen
        isOpen={lockedModalOpen}
        campaignTitle={campaignTitle}
        onLinkAccount={handleLinkAccountClick}
        onBackToCampaign={() => setLockedModalOpen(false)}
      />

      {/* Join Campaign Modal for non-logged-in users */}
      <JoinCampaignModal
        isOpen={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        campaignTitle={campaignTitle}
        campaignSlug={campaignSlug}
        onSignUp={() => {
          const redirectUrl = `/campaigns/${campaignSlug}?action=link-account`;
          router.push(`/register?redirect=${encodeURIComponent(redirectUrl)}`);
        }}
        onLogin={() => {
          const redirectUrl = `/campaigns/${campaignSlug}?action=link-account`;
          router.push(`/login?redirect=${encodeURIComponent(redirectUrl)}`);
        }}
      />

      {/* 3-Step Clipper Onboarding Modal */}
      <ClipperOnboardingModal
        isOpen={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        campaignId={campaignId}
        campaignTitle={campaignTitle}
        existingApplication={application}
        onSubmitted={(newApp) => {
          setApplication(newApp);
        }}
      />
    </div>
  );
}
