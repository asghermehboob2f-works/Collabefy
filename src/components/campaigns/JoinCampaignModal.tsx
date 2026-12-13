"use client";

import React from "react";
import Link from "next/link";
import { X, UserPlus, ArrowRight, ShieldCheck, Lock } from "lucide-react";

interface JoinCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaignTitle: string;
  campaignSlug: string;
  onSignUp: () => void;
  onLogin: () => void;
}

export function JoinCampaignModal({
  isOpen,
  onClose,
  campaignTitle,
  campaignSlug,
  onSignUp,
  onLogin,
}: JoinCampaignModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-surface-1 shadow-2xl overflow-hidden animate-slide-up">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 rounded-lg p-1.5 text-text-subtle hover:text-text hover:bg-surface-2 transition-colors"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Content */}
        <div className="p-6 sm:p-8 space-y-6 text-center">
          {/* Icon */}
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/15 border border-accent/30 text-accent">
            <UserPlus className="w-7 h-7" />
          </div>

          {/* Title */}
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-text">
              Join "{campaignTitle}"
            </h2>
            <p className="text-sm text-text-muted leading-relaxed">
              Create an account to unlock campaign participation, link your social accounts, and start earning from verified views.
            </p>
          </div>

          {/* Benefits List */}
          <div className="rounded-xl border border-border/60 bg-surface-2/40 p-5 space-y-3 text-left">
            <div className="flex items-center gap-3 text-xs font-mono text-accent">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Secure account with email verification</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
              <Lock className="w-4 h-4 shrink-0 text-accent" />
              <span>Link campaign Instagram account safely</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
              <ArrowRight className="w-4 h-4 shrink-0 text-accent" />
              <span>Submit content & earn on verified views</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            {/* Primary: Create Account */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignUp();
              }}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3.5 text-sm font-semibold text-accent-ink hover:opacity-95 transition-opacity shadow-sm"
            >
              <UserPlus className="w-4.5 h-4.5" />
              <span>Create Account & Join</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Secondary: Already have account */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogin();
              }}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-5 py-3 text-sm font-medium text-text hover:bg-surface-3 transition-colors"
            >
              <span>Already have an account? Sign In</span>
            </button>
          </div>

          {/* Privacy Note */}
          <p className="text-[11px] font-mono text-text-subtle">
            By continuing, you agree to our{" "}
            <Link href="/terms" className="underline hover:text-accent">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline hover:text-accent">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}