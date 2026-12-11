import { z } from "zod";

export const creatorFeedHeaderSchema = z.object({
  eyebrow: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().min(1).max(300),
  statusText: z.string().trim().min(1).max(120),
  isVisible: z.boolean().default(true),
});

export const creatorFeedItemCreateSchema = z.object({
  creatorName: z.string().trim().min(1, "Creator name is required").max(80),
  creatorHandle: z.string().trim().min(1, "Creator handle is required").max(60),
  avatarUrl: z.string().trim().min(1, "Avatar image URL is required"),
  thumbnailUrl: z.string().trim().min(1, "Thumbnail image URL is required"),
  brandName: z.string().trim().min(1, "Brand name is required").max(80),
  campaignTitle: z.string().trim().min(1, "Campaign title is required").max(160),
  campaignSlug: z.string().trim().min(1, "Campaign slug is required").max(120),
  platform: z.enum(["tiktok", "youtube_shorts", "instagram_reels", "x"]).default("tiktok"),
  verifiedViews: z.number().int().nonnegative().default(0),
  rewardEarned: z.number().nonnegative().default(0),
  publishedAt: z.string().trim().min(1).max(50).default("Recently"),
  sortOrder: z.number().int().nonnegative().default(0),
  isActive: z.boolean().default(true),
});

export const creatorFeedItemUpdateSchema = creatorFeedItemCreateSchema.partial();

export const creatorFeedReorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});
