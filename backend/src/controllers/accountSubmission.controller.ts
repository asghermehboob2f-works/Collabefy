import { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../database/prisma.js";
import { notifyAllAdmins } from "../services/adminNotification.service.js";

const createSubmissionSchema = z.object({
  instagramUrl: z
    .string()
    .trim()
    .min(5, "Please enter a valid Instagram profile URL")
    .refine((val) => {
      try {
        const parsed = new URL(val.startsWith("http") ? val : `https://${val}`);
        return Boolean(parsed.hostname && parsed.hostname.includes("."));
      } catch {
        return false;
      }
    }, "Please enter a valid Instagram URL (e.g. https://instagram.com/yourhandle)"),
  discordUsername: z
    .string()
    .trim()
    .min(2, "Discord username must be at least 2 characters")
    .max(60, "Discord username cannot exceed 60 characters"),
  campaignName: z.string().trim().max(160).optional(),
});

const sendCodeSchema = z.object({
  bioCode: z.string().trim().min(1, "Verification text/code is required").max(500),
});

const sendLinkSchema = z.object({
  finalLink: z
    .string()
    .trim()
    .min(5, "Please enter a valid link")
    .refine((val) => {
      try {
        const parsed = new URL(val.startsWith("http") ? val : `https://${val}`);
        return Boolean(parsed.hostname && parsed.hostname.includes("."));
      } catch {
        return false;
      }
    }, "Please enter a valid URL"),
  adminNote: z.string().trim().max(1000).optional(),
});

const rejectSchema = z.object({
  adminNote: z.string().trim().min(1, "Please provide a reason").max(1000),
});

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://")
    ? trimmed
    : `https://${trimmed}`;
}

async function generateReferenceCode(): Promise<string> {
  const count = await prisma.accountSubmission.count();
  let num = 100001 + count;
  for (let i = 0; i < 20; i++) {
    const code = `ACC-${num + i}`;
    const exists = await prisma.accountSubmission.findUnique({ where: { referenceCode: code } });
    if (!exists) return code;
  }
  return `ACC-${Date.now().toString().slice(-6)}`;
}

// Public (unlisted link): Submit Instagram URL & Discord Username
export async function createAccountSubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = createSubmissionSchema.parse(req.body);
    const resumeToken = crypto.randomBytes(16).toString("hex");
    const referenceCode = await generateReferenceCode();

    const created = await prisma.accountSubmission.create({
      data: {
        resumeToken,
        referenceCode,
        campaignName: body.campaignName || "Sad Baby x Nook Nooks",
        instagramUrl: normalizeUrl(body.instagramUrl),
        discordUsername: body.discordUsername,
        status: "WAITING_FOR_CODE",
      },
    });

    res.status(201).json({ success: true, data: created });

    void notifyAllAdmins({
      eventType: "ACCOUNT_SUBMISSION",
      priority: "HIGH",
      title: "New Account Verification Request",
      message: `${created.discordUsername} submitted ${created.instagramUrl} for ${created.campaignName}.`,
      destinationUrl: `/admin/account-submissions?ref=${created.referenceCode}`,
      relatedId: created.id,
      idempotencyKey: `acc-sub-${created.id}`,
    });
  } catch (err) {
    next(err);
  }
}

// Public (unlisted link): Fetch current state by resumeToken
export async function getAccountSubmissionSession(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token } = req.params;
    const record = await prisma.accountSubmission.findUnique({
      where: { resumeToken: token },
    });

    if (!record) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Submission session not found." },
      });
      return;
    }

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}

// Public (unlisted link): Clipper confirms they added the bio code
export async function confirmAccountSubmissionBio(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token } = req.params;
    const record = await prisma.accountSubmission.findUnique({
      where: { resumeToken: token },
    });

    if (!record) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Submission session not found." },
      });
      return;
    }

    if (record.status !== "CODE_SENT" && record.status !== "BIO_CONFIRMED") {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_STATE",
          message: "Bio verification code has not been sent yet.",
        },
      });
      return;
    }

    const updated =
      record.status === "BIO_CONFIRMED"
        ? record
        : await prisma.accountSubmission.update({
            where: { id: record.id },
            data: {
              status: "BIO_CONFIRMED",
              bioConfirmedAt: new Date(),
            },
          });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function ensureDefaultAccountSubmissionCampaign() {
  const count = await prisma.accountSubmissionCampaign.count();
  if (count === 0) {
    await prisma.accountSubmissionCampaign.create({
      data: { name: "Sad Baby x Nook Nooks", isActive: true, sortOrder: 0 },
    });
  }
}

// Public (unlisted link): Get active selectable campaigns
export async function getPublicAccountSubmissionCampaigns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureDefaultAccountSubmissionCampaign();
    const campaigns = await prisma.accountSubmissionCampaign.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.json({ success: true, data: campaigns });
  } catch (err) {
    next(err);
  }
}

// Admin: List all account submission campaigns
export async function getAdminAccountSubmissionCampaigns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureDefaultAccountSubmissionCampaign();
    const campaigns = await prisma.accountSubmissionCampaign.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.json({ success: true, data: campaigns });
  } catch (err) {
    next(err);
  }
}

// Admin: Create account submission campaign
export async function createAdminAccountSubmissionCampaign(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const schema = z.object({
      name: z.string().trim().min(2, "Campaign name must be at least 2 characters").max(120),
    });
    const { name } = schema.parse(req.body);
    const created = await prisma.accountSubmissionCampaign.create({
      data: { name, isActive: true },
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

// Admin: Update account submission campaign (rename or toggle active)
export async function updateAdminAccountSubmissionCampaign(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const schema = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    const existing = await prisma.accountSubmissionCampaign.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign not found" } });
      return;
    }

    const updated = await prisma.accountSubmissionCampaign.update({
      where: { id },
      data: body,
    });

    // Keep existing submissions aligned if admin renamed the campaign
    if (body.name && body.name !== existing.name) {
      await prisma.accountSubmission.updateMany({
        where: { campaignName: existing.name },
        data: { campaignName: body.name },
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Admin: Delete account submission campaign
export async function deleteAdminAccountSubmissionCampaign(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    await prisma.accountSubmissionCampaign.delete({ where: { id } });
    res.json({ success: true, message: "Campaign deleted" });
  } catch (err) {
    next(err);
  }
}

// Admin: List all account submissions (with campaign categorization)
export async function getAdminAccountSubmissions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureDefaultAccountSubmissionCampaign();
    const search = (req.query.search as string) || "";
    const status = (req.query.status as string) || "";
    const campaignName = (req.query.campaignName as string) || "";

    const where: any = {};
    if (status) where.status = status;
    if (campaignName) where.campaignName = campaignName;
    if (search.trim()) {
      const q = search.trim();
      where.OR = [
        { discordUsername: { contains: q } },
        { instagramUrl: { contains: q } },
        { referenceCode: { contains: q } },
        { campaignName: { contains: q } },
      ];
    }

    const [items, allCounts, campaignGroups, campaigns] = await Promise.all([
      prisma.accountSubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
      }),
      prisma.accountSubmission.groupBy({
        by: ["status"],
        where: campaignName ? { campaignName } : undefined,
        _count: { status: true },
      }),
      prisma.accountSubmission.groupBy({
        by: ["campaignName"],
        _count: { campaignName: true },
      }),
      prisma.accountSubmissionCampaign.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
    ]);

    const stats = {
      total: 0,
      waitingForCode: 0,
      codeSent: 0,
      bioConfirmed: 0,
      linkSent: 0,
      rejected: 0,
    };

    for (const row of allCounts) {
      const c = row._count.status;
      stats.total += c;
      if (row.status === "WAITING_FOR_CODE") stats.waitingForCode = c;
      if (row.status === "CODE_SENT") stats.codeSent = c;
      if (row.status === "BIO_CONFIRMED") stats.bioConfirmed = c;
      if (row.status === "LINK_SENT") stats.linkSent = c;
      if (row.status === "REJECTED") stats.rejected = c;
    }

    const campaignCounts: Record<string, number> = {};
    for (const cg of campaignGroups) {
      campaignCounts[cg.campaignName] = cg._count.campaignName;
    }

    res.json({ success: true, stats, campaignCounts, campaigns, data: items });
  } catch (err) {
    next(err);
  }
}

// Admin: Send manual bio verification text/code
export async function sendAdminBioCode(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const { bioCode } = sendCodeSchema.parse(req.body);

    const existing = await prisma.accountSubmission.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Submission not found" } });
      return;
    }

    const updated = await prisma.accountSubmission.update({
      where: { id },
      data: {
        bioCode,
        status: "CODE_SENT",
        codeSentAt: new Date(),
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Admin: Send final link after verifying bio
export async function sendAdminFinalLink(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const { finalLink, adminNote } = sendLinkSchema.parse(req.body);

    const existing = await prisma.accountSubmission.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Submission not found" } });
      return;
    }

    const updated = await prisma.accountSubmission.update({
      where: { id },
      data: {
        finalLink: normalizeUrl(finalLink),
        adminNote: adminNote || null,
        status: "LINK_SENT",
        linkSentAt: new Date(),
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Admin: Reject submission with note
export async function rejectAdminAccountSubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const { adminNote } = rejectSchema.parse(req.body);

    const existing = await prisma.accountSubmission.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Submission not found" } });
      return;
    }

    const updated = await prisma.accountSubmission.update({
      where: { id },
      data: {
        status: "REJECTED",
        adminNote,
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Admin: Delete submission
export async function deleteAdminAccountSubmission(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    await prisma.accountSubmission.delete({ where: { id } });
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    next(err);
  }
}
