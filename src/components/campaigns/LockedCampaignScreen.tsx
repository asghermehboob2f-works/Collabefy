"use client";

import React from "react";
import { Lock, Link2, ArrowLeft, X } from "lucide-react";

interface LockedCampaignScreenProps {
  isOpen: boolean;
  campaignTitle: string;
  onLinkAccount: () => void;
  onBackToCampaign: () => void;
}

export function LockedCampaignScreen({
  isOpen,
  campaignTitle,
  onLinkAccount,
  onBackToCampaign,
}: LockedCampaignScreenProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-surface-1 p-7 sm:p-8 shadow-2xl text-center space-y-5">
        <button
          type="button"
          onClick={onBackToCampaign}
          className="absolute top-4 right-4 rounded-md p-1.5 text-text-subtle hover:text-text hover:bg-surface-2 transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 border border-border text-accent shadow-inner">
          <Lock className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-subtle">
            {campaignTitle}
          </div>
          <h2 className="text-xl font-bold tracking-tight text-text">
            Unlock Full Campaign Access
          </h2>
          <p className="text-xs text-text-muted leading-relaxed">
            Link your campaign account and complete the verification process to unlock full campaign details and participation.
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onLinkAccount}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-ink hover:opacity-95 transition-opacity shadow-sm"
          >
            <Link2 className="w-4 h-4" />
            <span>Link Account</span>
          </button>
          <button
            type="button"
            onClick={onBackToCampaign}
            className="w-full flex items-center justify-center gap-2 rounded-md border border-border bg-surface-2 px-4 py-2.5 text-xs font-medium text-text hover:bg-surface-3 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Campaign</span>
          </button>
        </div>
      </div>
    </div>
  );
}
