import { z } from "zod";

export const clipperApplicationSubmitSchema = z.object({
  discordUsername: z
    .string()
    .trim()
    .min(2, "Discord username must be at least 2 characters")
    .max(50, "Discord username cannot exceed 50 characters"),
  instagramUsername: z
    .string()
    .trim()
    .min(2, "Instagram username is required")
    .max(60, "Instagram username cannot exceed 60 characters"),
  instagramProfileUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        try {
          const parsed = new URL(val.startsWith("http") ? val : `https://${val}`);
          return Boolean(parsed.hostname && parsed.hostname.includes("."));
        } catch {
          return false;
        }
      },
      { message: "Please enter a valid Instagram profile URL" }
    ),
  accountUsername: z
    .string()
    .trim()
    .min(2, "Campaign Instagram account username is required")
    .max(80),
  accountEmail: z
    .string()
    .trim()
    .email("Please enter a valid account email")
    .optional()
    .or(z.literal("")),
  accountPassword: z
    .string()
    .min(4, "Account password is required for authorized campaign account onboarding")
    .max(200)
    .optional()
    .or(z.literal("")),
  accountType: z
    .enum(["COLLABEFY_MANAGED", "AUTHORIZED_CAMPAIGN_ACCOUNT", "DELEGATED_META_ACCESS"])
    .default("COLLABEFY_MANAGED"),
  authorizationConfirmed: z
    .boolean()
    .refine((val) => val === true, {
      message:
        "You must confirm that this is a Collabefy-owned or authorized campaign account.",
    }),
});

export const clipperApplicationUpdateSchema = clipperApplicationSubmitSchema.partial();

export const adminClipperStatusSchema = z.object({
  applicationStatus: z.enum([
    "NOT_STARTED",
    "INCOMPLETE",
    "SUBMITTED",
    "VERIFICATION_PENDING",
    "UNDER_REVIEW",
    "APPROVED",
    "REJECTED",
    "ADDITIONAL_INFO_REQUIRED",
    "WITHDRAWN",
  ]),
  verificationStatus: z.enum(["PENDING", "VERIFIED", "FAILED"]).optional(),
  moderatorNotes: z.string().trim().max(2000).optional(),
  rejectionReason: z.string().trim().max(1000).optional(),
});

export const adminClipperActionNotesSchema = z.object({
  notes: z.string().trim().min(1, "Notes or reason required").max(2000),
});

export const adminAssignModeratorSchema = z.object({
  moderatorId: z.string().trim().min(1, "Moderator ID is required"),
});

export const campaignAccountCreateSchema = z.object({
  campaignId: z.string().min(1),
  accountUsername: z.string().trim().min(2).max(80),
  accountEmail: z.string().trim().email().optional().or(z.literal("")),
  password: z.string().min(4).max(200).optional(),
  accountOwnershipType: z
    .enum(["COLLABEFY_MANAGED", "AUTHORIZED_CAMPAIGN_ACCOUNT", "DELEGATED_META_ACCESS"])
    .default("COLLABEFY_MANAGED"),
  authorizationStatus: z.enum(["PENDING", "VERIFIED", "REVOKED"]).default("PENDING"),
  assignedModeratorId: z.string().optional(),
});

export const campaignAccountUpdateSchema = z.object({
  accountUsername: z.string().trim().min(2).max(80).optional(),
  accountEmail: z.string().trim().email().optional().or(z.literal("")),
  accountOwnershipType: z
    .enum(["COLLABEFY_MANAGED", "AUTHORIZED_CAMPAIGN_ACCOUNT", "DELEGATED_META_ACCESS"])
    .optional(),
  authorizationStatus: z.enum(["PENDING", "VERIFIED", "REVOKED"]).optional(),
  assignedModeratorId: z.string().nullable().optional(),
});

export const credentialRotateSchema = z.object({
  newPassword: z.string().min(4, "New password must be at least 4 characters").max(200),
});

export const credentialRevealSchema = z.object({
  adminPassword: z.string().min(1, "Fresh administrator password confirmation is required"),
});
