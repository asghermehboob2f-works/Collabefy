import { z } from "zod";

const urlOrEmpty = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val || val === "") return true;
      try {
        const parsed = new URL(val.startsWith("http") ? val : `https://${val}`);
        return Boolean(parsed.hostname && parsed.hostname.includes("."));
      } catch {
        return false;
      }
    },
    { message: "Must be a valid social profile URL (e.g. https://instagram.com/handle)" }
  )
  .optional()
  .or(z.literal(""));

export const joinCampaignSchema = z
  .object({
    campaignId: z.string().min(1, "Campaign ID is required"),
    creatorName: z.string().trim().min(2, "Creator name must be at least 2 characters").max(100).optional(),
    instagramUrl: urlOrEmpty,
    youtubeUrl: urlOrEmpty,
    tiktokUrl: urlOrEmpty,
    otherPlatform: z.string().trim().max(50).optional().or(z.literal("")),
    otherPlatformUrl: urlOrEmpty,
    additionalInfo: z.string().trim().max(1000).optional().or(z.literal("")),
  })
  .refine(
    (data) =>
      Boolean(
        data.instagramUrl?.trim() ||
          data.youtubeUrl?.trim() ||
          data.tiktokUrl?.trim() ||
          data.otherPlatformUrl?.trim()
      ),
    {
      message: "Please provide at least one social media profile URL for this campaign.",
      path: ["instagramUrl"],
    }
  );

export const updateParticipationLinksSchema = z
  .object({
    instagramUrl: urlOrEmpty,
    youtubeUrl: urlOrEmpty,
    tiktokUrl: urlOrEmpty,
    otherPlatform: z.string().trim().max(50).optional().or(z.literal("")),
    otherPlatformUrl: urlOrEmpty,
    additionalInfo: z.string().trim().max(1000).optional().or(z.literal("")),
  })
  .refine(
    (data) =>
      Boolean(
        data.instagramUrl?.trim() ||
          data.youtubeUrl?.trim() ||
          data.tiktokUrl?.trim() ||
          data.otherPlatformUrl?.trim()
      ),
    {
      message: "At least one social media profile URL must remain linked to this campaign.",
      path: ["instagramUrl"],
    }
  );

export const adminUpdateParticipationStatusSchema = z.object({
  status: z.enum(["PENDING_REVIEW", "APPROVED", "REJECTED", "ACTIVE", "COMPLETED", "WITHDRAWN"]),
  internalNotes: z.string().trim().max(2000).optional().or(z.literal("")),
});
