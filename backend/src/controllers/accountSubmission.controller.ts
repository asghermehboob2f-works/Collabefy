import { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../database/prisma.js";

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

// Admin: List all account submissions
export async function getAdminAccountSubmissions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = (req.query.search as string) || "";
    const status = (req.query.status as string) || "";

    const where: any = {};
    if (status) where.status = status;
    if (search.trim()) {
      const q = search.trim();
      where.OR = [
        { discordUsername: { contains: q } },
        { instagramUrl: { contains: q } },
        { referenceCode: { contains: q } },
        { campaignName: { contains: q } },
      ];
    }

    const [items, allCounts] = await Promise.all([
      prisma.accountSubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
      }),
      prisma.accountSubmission.groupBy({
        by: ["status"],
        _count: { status: true },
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

    res.json({ success: true, stats, data: items });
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
