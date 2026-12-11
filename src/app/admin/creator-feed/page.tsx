"use client";

import React, { useState, useEffect, useCallback } from "react";
import { apiGet, apiPost, apiPatch, apiPut, apiDelete } from "@/lib/api-client";
import { PlatformIcon } from "@/components/PlatformIcons";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { formatCompactNumber, formatCurrency } from "@/lib/utils";
import { PlatformType } from "@/types";
import {
  Sparkles,
  Plus,
  Edit,
  Trash2,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface CreatorFeedHeader {
  eyebrow: string;
  title: string;
  subtitle: string;
  statusText: string;
  isVisible: boolean;
}

interface CreatorFeedItem {
  id: string;
  creatorName: string;
  creatorHandle: string;
  avatarUrl: string;
  thumbnailUrl: string;
  brandName: string;
  campaignTitle: string;
  campaignSlug: string;
  platform: PlatformType;
  verifiedViews: number;
  rewardEarned: number;
  publishedAt: string;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY_FORM: Omit<CreatorFeedItem, "id" | "sortOrder"> = {
  creatorName: "",
  creatorHandle: "@",
  avatarUrl: "",
  thumbnailUrl: "",
  brandName: "",
  campaignTitle: "",
  campaignSlug: "",
  platform: "tiktok",
  verifiedViews: 10000,
  rewardEarned: 500,
  publishedAt: "2 days ago",
  isActive: true,
};

export default function AdminCreatorFeedPage() {
  const [header, setHeader] = useState<CreatorFeedHeader>({
    eyebrow: "Live Creator Feed",
    title: "Recent Creator Activity & Published Work",
    subtitle: "Real creator submissions audited through Collabefy verification with confirmed view performance.",
    statusText: "Verified performance only • No fabricated stats",
    isVisible: true,
  });
  const [items, setItems] = useState<CreatorFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingHeader, setSavingHeader] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CreatorFeedItem | null>(null);
  const [form, setForm] = useState<Omit<CreatorFeedItem, "id" | "sortOrder">>(EMPTY_FORM);
  const [savingItem, setSavingItem] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchFeed = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiGet<{
        success: boolean;
        data: { header: CreatorFeedHeader; items: CreatorFeedItem[] };
      }>("/api/v1/creator-feed/admin/all");

      if (res?.data) {
        if (res.data.header) setHeader(res.data.header);
        if (Array.isArray(res.data.items)) setItems(res.data.items);
      }
    } catch (err: any) {
      showToast(err.message || "Failed to load creator feed", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingHeader(true);
      await apiPut("/api/v1/creator-feed/admin/header", header);
      showToast("Section header settings saved.");
    } catch (err: any) {
      showToast(err.message || "Failed to save header", "error");
    } finally {
      setSavingHeader(false);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: CreatorFeedItem) => {
    setEditingItem(item);
    setForm({
      creatorName: item.creatorName,
      creatorHandle: item.creatorHandle,
      avatarUrl: item.avatarUrl,
      thumbnailUrl: item.thumbnailUrl,
      brandName: item.brandName,
      campaignTitle: item.campaignTitle,
      campaignSlug: item.campaignSlug,
      platform: item.platform,
      verifiedViews: item.verifiedViews,
      rewardEarned: item.rewardEarned,
      publishedAt: item.publishedAt,
      isActive: item.isActive,
    });
    setModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingItem(true);
      const payload = {
        ...form,
        verifiedViews: Number(form.verifiedViews) || 0,
        rewardEarned: Number(form.rewardEarned) || 0,
      };
      if (editingItem) {
        const res = await apiPatch<{ success: boolean; data: CreatorFeedItem }>(
          `/api/v1/creator-feed/admin/items/${editingItem.id}`,
          payload
        );
        if (res?.data) {
          setItems((prev) => prev.map((it) => (it.id === editingItem.id ? res.data : it)));
        }
        showToast("Creator feed card updated.");
      } else {
        const res = await apiPost<{ success: boolean; data: CreatorFeedItem }>(
          "/api/v1/creator-feed/admin/items",
          payload
        );
        if (res?.data) {
          setItems((prev) => [...prev, res.data]);
        }
        showToast("New creator feed card added.");
      }
      setModalOpen(false);
    } catch (err: any) {
      showToast(err.message || "Failed to save card", "error");
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleActive = async (item: CreatorFeedItem) => {
    try {
      const res = await apiPatch<{ success: boolean; data: CreatorFeedItem }>(
        `/api/v1/creator-feed/admin/items/${item.id}`,
        { isActive: !item.isActive }
      );
      if (res?.data) {
        setItems((prev) => prev.map((it) => (it.id === item.id ? res.data : it)));
        showToast(res.data.isActive ? "Card visible on homepage" : "Card hidden from homepage");
      }
    } catch (err: any) {
      showToast(err.message || "Failed to toggle visibility", "error");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this creator feed card permanently?")) return;
    try {
      await apiDelete(`/api/v1/creator-feed/admin/items/${id}`);
      setItems((prev) => prev.filter((it) => it.id !== id));
      showToast("Card deleted.");
    } catch (err: any) {
      showToast(err.message || "Failed to delete card", "error");
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setItems(reordered);

    try {
      await apiPut("/api/v1/creator-feed/admin/reorder", {
        orderedIds: reordered.map((it) => it.id),
      });
    } catch (err: any) {
      showToast(err.message || "Failed to save order", "error");
      fetchFeed();
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-mono shadow-2xl ${
            toast.type === "success"
              ? "bg-surface-1 border-accent text-accent"
              : "bg-surface-1 border-danger text-danger"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-accent">
              Homepage CMS • Live Creator Feed
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">
            Recent Creator Activity &amp; Published Work
          </h1>
          <p className="mt-1 text-xs text-text-muted">
            Customize the section heading, visibility, and creator showcase cards rendered on the public homepage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchFeed}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text hover:bg-surface-3"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:opacity-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Feed Card</span>
          </button>
        </div>
      </div>

      {/* Section Header Settings */}
      <form onSubmit={handleSaveHeader} className="rounded-xl border border-border bg-surface-1 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-xs font-mono font-semibold uppercase tracking-wider text-text">
            Section Header &amp; Visibility
          </h2>
          <label className="flex items-center gap-2 text-xs font-mono text-text cursor-pointer">
            <input
              type="checkbox"
              checked={header.isVisible}
              onChange={(e) => setHeader({ ...header, isVisible: e.target.checked })}
              className="rounded border-border accent-accent"
            />
            <span>Show Section on Homepage</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="font-mono text-text-subtle uppercase block mb-1">Eyebrow Label</label>
            <input
              type="text"
              required
              value={header.eyebrow}
              onChange={(e) => setHeader({ ...header, eyebrow: e.target.value })}
              className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="font-mono text-text-subtle uppercase block mb-1">Right Status Pill</label>
            <input
              type="text"
              required
              value={header.statusText}
              onChange={(e) => setHeader({ ...header, statusText: e.target.value })}
              className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="font-mono text-text-subtle uppercase block mb-1">Section Title</label>
            <input
              type="text"
              required
              value={header.title}
              onChange={(e) => setHeader({ ...header, title: e.target.value })}
              className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="font-mono text-text-subtle uppercase block mb-1">Section Subtitle</label>
            <input
              type="text"
              required
              value={header.subtitle}
              onChange={(e) => setHeader({ ...header, subtitle: e.target.value })}
              className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingHeader}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingHeader ? "Saving..." : "Save Header Settings"}</span>
          </button>
        </div>
      </form>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className={`flex flex-col rounded-xl border bg-surface-1 overflow-hidden transition-all ${
              item.isActive ? "border-border" : "border-border/50 opacity-60"
            }`}
          >
            <div className="relative aspect-video w-full bg-surface-2 overflow-hidden">
              <img src={item.thumbnailUrl} alt={item.campaignTitle} className="w-full h-full object-cover" />
              <div className="absolute top-2 right-2 rounded bg-bg/85 px-2 py-0.5 border border-border text-text">
                <PlatformIcon platform={item.platform} className="w-3.5 h-3.5" />
              </div>
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-mono">
                <span className="rounded bg-surface-2/90 px-1.5 py-0.5 border border-border text-text">
                  {item.brandName}
                </span>
                <span className="text-text-muted text-[10px] bg-bg/70 px-1.5 py-0.5 rounded">{item.publishedAt}</span>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <img
                    src={item.avatarUrl}
                    alt={item.creatorName}
                    className="w-7 h-7 rounded-full object-cover border border-border"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-text truncate">{item.creatorName}</div>
                    <div className="text-[11px] font-mono text-text-muted truncate">{item.creatorHandle}</div>
                  </div>
                </div>
                <div className="text-xs font-medium text-text line-clamp-1">{item.campaignTitle}</div>
              </div>

              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs font-mono">
                <div>
                  <div className="text-[10px] text-text-subtle">Verified Views</div>
                  <div className="font-semibold text-text">{formatCompactNumber(item.verifiedViews)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-text-subtle">Reward</div>
                  <div className="font-semibold text-accent">{formatCurrency(item.rewardEarned)}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded bg-surface-2 border border-border text-text-subtle hover:text-text disabled:opacity-30"
                    title="Move Left"
                  >
                    <ArrowUp className="w-3 h-3 -rotate-90" />
                  </button>
                  <button
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1.5 rounded bg-surface-2 border border-border text-text-subtle hover:text-text disabled:opacity-30"
                    title="Move Right"
                  >
                    <ArrowDown className="w-3 h-3 -rotate-90" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleActive(item)}
                    className="p-1.5 rounded bg-surface-2 border border-border text-text-subtle hover:text-accent"
                    title={item.isActive ? "Hide Card" : "Show Card"}
                  >
                    {item.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => openEditModal(item)}
                    className="p-1.5 rounded bg-accent/10 border border-accent/20 text-accent hover:bg-accent/20"
                    title="Edit Card"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 rounded bg-danger/10 border border-danger/20 text-danger hover:bg-danger/20"
                    title="Delete Card"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-surface-1 border border-border rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="p-5 border-b border-border bg-surface-2/70 flex items-center justify-between">
              <h3 className="font-bold text-base text-text">
                {editingItem ? "Edit Creator Feed Card" : "Add Creator Feed Card"}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-text-subtle hover:text-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ImageUploadField
                  label="Card Thumbnail"
                  value={form.thumbnailUrl}
                  onChange={(url) => setForm({ ...form, thumbnailUrl: url })}
                  aspectRatio="video"
                  mediaType="thumbnail"
                  required
                />
                <ImageUploadField
                  label="Creator Avatar"
                  value={form.avatarUrl}
                  onChange={(url) => setForm({ ...form, avatarUrl: url })}
                  aspectRatio="square"
                  mediaType="brand-logo"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Creator Name *</label>
                  <input
                    type="text"
                    required
                    value={form.creatorName}
                    onChange={(e) => setForm({ ...form, creatorName: e.target.value })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Creator Handle *</label>
                  <input
                    type="text"
                    required
                    value={form.creatorHandle}
                    onChange={(e) => setForm({ ...form, creatorHandle: e.target.value })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Brand Name *</label>
                  <input
                    type="text"
                    required
                    value={form.brandName}
                    onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Platform</label>
                  <select
                    value={form.platform}
                    onChange={(e) => setForm({ ...form, platform: e.target.value as PlatformType })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
                  >
                    <option value="tiktok">TikTok</option>
                    <option value="youtube_shorts">YouTube Shorts</option>
                    <option value="instagram_reels">Instagram Reels</option>
                    <option value="x">X (Twitter)</option>
                  </select>
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Campaign Title *</label>
                  <input
                    type="text"
                    required
                    value={form.campaignTitle}
                    onChange={(e) => setForm({ ...form, campaignTitle: e.target.value })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Campaign Slug *</label>
                  <input
                    type="text"
                    required
                    value={form.campaignSlug}
                    onChange={(e) => setForm({ ...form, campaignSlug: e.target.value })}
                    placeholder="e.g. cursor-ai-launch"
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Verified Views</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.verifiedViews}
                    onChange={(e) => setForm({ ...form, verifiedViews: Number(e.target.value) })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Reward Earned (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.rewardEarned}
                    onChange={(e) => setForm({ ...form, rewardEarned: Number(e.target.value) })}
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono text-text-subtle uppercase block mb-1">Published Label</label>
                  <input
                    type="text"
                    required
                    value={form.publishedAt}
                    onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                    placeholder="e.g. 2 days ago"
                    className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-text focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 font-mono text-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-border accent-accent"
                    />
                    <span>Active on Homepage</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-border bg-surface-2 text-text hover:bg-surface-3"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-ink font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingItem ? "Saving..." : editingItem ? "Save Changes" : "Create Card"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
