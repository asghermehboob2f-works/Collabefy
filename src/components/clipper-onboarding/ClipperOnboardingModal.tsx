"use client";

import React, { useState, useEffect } from "react";
import { apiPost, apiPatch } from "@/lib/api-client";
import { PlatformIcon } from "../PlatformIcons";
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Lock,
  ExternalLink,
  Edit3,
  Send,
} from "lucide-react";

const DISCORD_ONBOARDING_URL = "https://discord.gg/jReYUWAuj";

interface ClipperOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaignId: string;
  campaignTitle: string;
  existingApplication?: any | null;
  onSubmitted: (application: any) => void;
}

export function ClipperOnboardingModal({
  isOpen,
  onClose,
  campaignId,
  campaignTitle,
  existingApplication,
  onSubmitted,
}: ClipperOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1 — Clipper Information
  const [discordUsername, setDiscordUsername] = useState("");
  const [instagramUsername, setInstagramUsername] = useState("");
  const [instagramProfileUrl, setInstagramProfileUrl] = useState("");

  // Step 2 — Campaign Instagram Account Credentials (never saved to localStorage)
  const [accountUsername, setAccountUsername] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountType, setAccountType] = useState<
    "COLLABEFY_MANAGED" | "AUTHORIZED_CAMPAIGN_ACCOUNT" | "DELEGATED_META_ACCESS"
  >("COLLABEFY_MANAGED");
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<any | null>(null);
  const [ticketCreated, setTicketCreated] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (existingApplication) {
      setDiscordUsername(existingApplication.discordUsername || "");
      setInstagramUsername(existingApplication.instagramUsername || "");
      setInstagramProfileUrl(existingApplication.instagramProfileUrl || "");
      setAccountUsername(existingApplication.campaignAccount?.accountUsername || "");
      setAccountEmail(existingApplication.campaignAccount?.accountEmail || "");
      setAccountType(existingApplication.accountType || "COLLABEFY_MANAGED");
      setAuthorizationConfirmed(Boolean(existingApplication.authorizationConfirmed));

      if (
        ["SUBMITTED", "VERIFICATION_PENDING", "UNDER_REVIEW"].includes(
          existingApplication.applicationStatus
        )
      ) {
        setSubmittedRecord(existingApplication);
        setStep(4);
      } else {
        setStep(1);
      }
    } else {
      setStep(1);
      setSubmittedRecord(null);
      setAccountPassword("");
    }
  }, [isOpen, existingApplication]);

  if (!isOpen) return null;

  const validateStep1 = (): boolean => {
    setError(null);
    if (discordUsername.trim().length < 2) {
      setError("Please enter your Discord username.");
      return false;
    }
    if (instagramUsername.trim().length < 2) {
      setError("Please enter your Instagram username.");
      return false;
    }
    try {
      const u = instagramProfileUrl.trim();
      const parsed = new URL(u.startsWith("http") ? u : `https://${u}`);
      if (!parsed.hostname.includes(".")) throw new Error("invalid");
    } catch {
      setError("Please enter a valid Instagram profile URL (e.g. https://instagram.com/handle).");
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    setError(null);
    if (accountUsername.trim().length < 2) {
      setError("Please enter the campaign Instagram account username.");
      return false;
    }
    if (
      accountType !== "DELEGATED_META_ACCESS" &&
      !existingApplication?.campaignAccount?.hasStoredCredential &&
      accountPassword.length < 4
    ) {
      setError("Please provide the password for this authorized campaign account (minimum 4 characters).");
      return false;
    }
    if (!authorizationConfirmed) {
      setError(
        "You must confirm that this is a Collabefy-owned or authorized campaign account."
      );
      return false;
    }
    return true;
  };

  const handleSubmitApplication = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        discordUsername: discordUsername.trim(),
        instagramUsername: instagramUsername.trim(),
        instagramProfileUrl: instagramProfileUrl.trim(),
        accountUsername: accountUsername.trim(),
        accountEmail: accountEmail.trim(),
        accountPassword: accountPassword || undefined,
        accountType,
        authorizationConfirmed,
      };

      const isEditableUpdate =
        existingApplication &&
        ["INCOMPLETE", "ADDITIONAL_INFO_REQUIRED"].includes(existingApplication.applicationStatus);

      const res = isEditableUpdate
        ? await apiPatch<{ success: boolean; data: any }>(
            `/api/v1/clipper/applications/${existingApplication.id}`,
            payload
          )
        : await apiPost<{ success: boolean; data: any; ticketCreated?: boolean }>(
            `/api/v1/campaigns/${campaignId}/clipper-applications`,
            payload
          );

      // Clear password from memory immediately after submit
      setAccountPassword("");

      if (res?.data) {
        setSubmittedRecord(res.data);
        setTicketCreated(Boolean((res as any).ticketCreated));
        setStep(4);
        onSubmitted(res.data);
      }
    } catch (err: any) {
      setError(err.message || "Failed to submit your Clipper application.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl border border-border bg-surface-1 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border bg-surface-2/70 flex items-center justify-between shrink-0">
          <div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-accent">
              Clipper Onboarding • {campaignTitle}
            </span>
            <h3 className="text-base font-bold text-text mt-0.5">
              {step === 1 && "Step 1 — Clipper Information"}
              {step === 2 && "Step 2 — Campaign Instagram Account"}
              {step === 3 && "Step 3 — Review Application"}
              {step === 4 && "Application Confirmation"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-text-subtle hover:text-text hover:bg-surface-2 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        {step < 4 && (
          <div className="px-6 py-3 border-b border-border bg-surface-2/30 flex items-center gap-2 text-[11px] font-mono">
            {[
              { num: 1, label: "1. Clipper Info" },
              { num: 2, label: "2. Campaign Account" },
              { num: 3, label: "3. Review & Submit" },
            ].map((s) => (
              <div
                key={s.num}
                className={`flex-1 text-center py-1.5 rounded border ${
                  step === s.num
                    ? "bg-accent/15 border-accent/40 text-accent font-semibold"
                    : step > s.num
                    ? "bg-surface-2 border-border text-text"
                    : "bg-surface-1 border-border/50 text-text-subtle"
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="rounded-lg border border-danger/40 bg-danger/10 p-3.5 flex items-start gap-2.5 text-xs text-danger">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                  Discord Username <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={discordUsername}
                  onChange={(e) => setDiscordUsername(e.target.value)}
                  placeholder="e.g. clipper_alex"
                  className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                  Instagram Username <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={instagramUsername}
                  onChange={(e) => setInstagramUsername(e.target.value)}
                  placeholder="e.g. alex_clips"
                  className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                  Instagram Profile URL <span className="text-danger">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={instagramProfileUrl}
                  onChange={(e) => setInstagramProfileUrl(e.target.value)}
                  placeholder="https://instagram.com/alex_clips"
                  className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep1()) setStep(2);
                  }}
                  className="flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95"
                >
                  <span>Continue to Campaign Account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-surface-2/60 p-3.5 flex items-start gap-2.5 text-xs text-text-muted leading-relaxed">
                <Lock className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <span>
                  Only provide credentials for Collabefy-owned or explicitly authorized campaign accounts. Credentials are encrypted at rest in our secrets vault and never shared via Discord or email.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                    Campaign Instagram Username <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={accountUsername}
                    onChange={(e) => setAccountUsername(e.target.value)}
                    placeholder="campaign_ig_handle"
                    className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-xs font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                    Account Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="account@collabefy.com"
                    className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-xs font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as any)}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2.5 text-xs text-text focus:border-accent focus:outline-none"
                  >
                    <option value="COLLABEFY_MANAGED">Collabefy-Owned Campaign Account</option>
                    <option value="AUTHORIZED_CAMPAIGN_ACCOUNT">Authorized Campaign Account</option>
                    <option value="DELEGATED_META_ACCESS">Delegated Meta Account Access</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                    Campaign Assignment
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={campaignTitle}
                    className="w-full rounded-md border border-border bg-surface-2/50 px-3 py-2.5 text-xs text-text-muted cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-mono text-text-subtle uppercase block mb-1.5">
                  Instagram Account Password{" "}
                  {accountType !== "DELEGATED_META_ACCESS" && <span className="text-danger">*</span>}
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  placeholder={
                    existingApplication?.campaignAccount?.hasStoredCredential
                      ? "Leave blank to keep existing stored credential"
                      : "Enter authorized campaign account password"
                  }
                  className="w-full rounded-md border border-border bg-surface-2 px-3.5 py-2.5 text-xs font-mono text-text focus:border-accent focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-border bg-surface-2/40 cursor-pointer text-xs text-text-muted leading-relaxed">
                <input
                  type="checkbox"
                  checked={authorizationConfirmed}
                  onChange={(e) => setAuthorizationConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-border accent-accent"
                />
                <span>
                  I confirm that this is a Collabefy-owned or authorized campaign account and that I am authorized to provide these credentials for campaign management.
                </span>
              </label>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-4 py-2.5 text-xs font-medium text-text hover:bg-surface-3"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep2()) setStep(3);
                  }}
                  className="flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95"
                >
                  <span>Review Application</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-border bg-surface-2/40 p-4 space-y-2.5 font-mono">
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-text-subtle">Campaign:</span>
                  <span className="text-text font-semibold">{campaignTitle}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-text-subtle">Discord Username:</span>
                  <span className="text-text">{discordUsername}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-text-subtle">Instagram Username:</span>
                  <span className="text-text">@{instagramUsername.replace(/^@/, "")}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-text-subtle">Instagram Profile URL:</span>
                  <span className="text-accent truncate max-w-[260px]">{instagramProfileUrl}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-text-subtle">Campaign Account:</span>
                  <span className="text-text">@{accountUsername.replace(/^@/, "")} ({accountType.replace(/_/g, " ")})</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-text-subtle">Authorization Status:</span>
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Confirmed
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-4 py-2.5 text-xs font-medium text-text hover:bg-surface-3"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Information</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitApplication}
                  className="flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Submitting Application..." : "Submit Application"}</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 4 — CONFIRMATION SCREEN */}
          {step === 4 && submittedRecord && (
            <div className="space-y-5 text-center py-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/15 border border-accent/30 text-accent">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-text">
                  Your Clipper Application Has Been Submitted
                </h3>
                <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
                  Your account information has been successfully submitted. The next step is to connect with our moderation team on Discord to complete your campaign onboarding.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-surface-2/60 p-4 text-left text-xs font-mono space-y-2">
                <div className="flex justify-between">
                  <span className="text-text-subtle">Application Reference ID:</span>
                  <span className="text-accent font-bold">{submittedRecord.referenceCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-subtle">Campaign Name:</span>
                  <span className="text-text">{campaignTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-subtle">Instagram Username:</span>
                  <span className="text-text">@{submittedRecord.instagramUsername}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-subtle">Application Status:</span>
                  <span className="text-amber-400 font-semibold">
                    {submittedRecord.applicationStatus?.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-subtle">Submission Date:</span>
                  <span className="text-text">
                    {new Date(submittedRecord.submittedAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-text-subtle">
                {ticketCreated && submittedRecord.discordTicketId
                  ? `Private Discord ticket (${submittedRecord.discordTicketId}) created. Open Discord below to talk with a moderator.`
                  : "Join our Discord server and open a support ticket with your Application Reference ID so a moderator can review and approve your onboarding."}
              </p>

              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
                <a
                  href={submittedRecord.discordTicketUrl || DISCORD_ONBOARDING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:opacity-95 shadow"
                >
                  <PlatformIcon platform="discord" className="w-4 h-4" />
                  <span>Talk to a Moderator</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-border bg-surface-2 px-5 py-2.5 text-xs font-medium text-text hover:bg-surface-3"
                >
                  Back to Campaign
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
