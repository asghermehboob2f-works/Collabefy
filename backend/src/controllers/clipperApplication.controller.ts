import { Request, Response, NextFunction } from "express";
import { prisma } from "../database/prisma.js";
import { config } from "../config/env.js";
import { comparePassword } from "../utils/password.js";
import { logAdminActivity } from "../middleware/auditLogger.js";
import { logAccountActivity, ensureCreatorProfileAndCode } from "../utils/creatorId.js";
import {
  createVaultSecret,
  rotateVaultSecret,
  decryptCredential,
  recordCredentialAccess,
} from "../services/credentialVault.service.js";
import { createClipperOnboardingTicket, DEFAULT_CLIPPER_DISCORD_URL } from "../services/discordBot.service.js";
import { notifyAllAdmins } from "../services/adminNotification.service.js";
import {
  clipperApplicationSubmitSchema,
  clipperApplicationUpdateSchema,
  adminClipperStatusSchema,
  adminClipperActionNotesSchema,
  adminAssignModeratorSchema,
  campaignAccountCreateSchema,
  campaignAccountUpdateSchema,
  credentialRotateSchema,
  credentialRevealSchema,
} from "../validators/clipperApplication.validator.js";

function normalizeProfileUrl(raw: string): string {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

async function generateNextApplicationRef(tx: any = prisma): Promise<string> {
  const existing = await tx.clipperApplication.findMany({
    select: { referenceCode: true },
  });
  let maxNum = 100000;
  for (const r of existing) {
    const m = /^APP-(\d+)$/.exec(r.referenceCode || "");
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `APP-${maxNum + 1}`;
}

function sanitizeCampaignAccount(acc: any) {
  if (!acc) return null;
  const { vaultSecret, encryptedCredentialRef, ...rest } = acc;
  return {
    ...rest,
    hasStoredCredential: Boolean(encryptedCredentialRef),
    credentialMasked: encryptedCredentialRef ? "••••••••••••" : null,
  };
}

function sanitizeApplication(app: any) {
  if (!app) return null;
  return {
    ...app,
    campaignAccount: app.campaignAccount ? sanitizeCampaignAccount(app.campaignAccount) : null,
  };
}

async function verifyFreshAdminPassword(req: Request, passwordToCheck: string): Promise<boolean> {
  if (!req.user) return false;
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) return false;

  const cleanEnvPass = config.adminPassword.trim().replace(/^["']|["']$/g, "");
  if ((user.role === "SUPER_ADMIN" || user.role === "ADMIN") && passwordToCheck === cleanEnvPass) {
    return true;
  }
  return comparePassword(passwordToCheck, user.passwordHash);
}

// ============================================================================
// CLIPPER ENDPOINTS
// ============================================================================

export async function submitClipperApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
      return;
    }

    const { campaignId } = req.params;
    const data = clipperApplicationSubmitSchema.parse(req.body);

    const campaign = await prisma.campaign.findFirst({
      where: { OR: [{ id: campaignId }, { slug: campaignId }] },
    });
    if (!campaign) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign not found" } });
      return;
    }
    if (campaign.status !== "ACTIVE") {
      res.status(400).json({
        success: false,
        error: { code: "CAMPAIGN_INACTIVE", message: "This campaign is not accepting new applications." },
      });
      return;
    }

    const existing = await prisma.clipperApplication.findUnique({
      where: { userId_campaignId: { userId: req.user.userId, campaignId: campaign.id } },
      include: { campaignAccount: true },
    });

    if (
      existing &&
      !["NOT_STARTED", "INCOMPLETE", "ADDITIONAL_INFO_REQUIRED", "WITHDRAWN"].includes(
        existing.applicationStatus
      )
    ) {
      res.status(409).json({
        success: false,
        error: {
          code: "APPLICATION_EXISTS",
          message: `You already have an application (${existing.applicationStatus}) for this campaign.`,
        },
        data: sanitizeApplication(existing),
      });
      return;
    }

    const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;
    const creatorCode = await ensureCreatorProfileAndCode(req.user.userId);

    const saved = await prisma.$transaction(async (tx) => {
      let secretId: string | null = existing?.campaignAccount?.encryptedCredentialRef || null;
      if (data.accountPassword && data.accountPassword.trim().length > 0) {
        if (secretId) {
          secretId = await rotateVaultSecret(secretId, data.accountPassword);
        } else {
          secretId = await createVaultSecret(data.accountPassword, tx);
        }
      }

      let accountId: string;
      if (existing?.campaignAccountId) {
        const updatedAcc = await tx.campaignInstagramAccount.update({
          where: { id: existing.campaignAccountId },
          data: {
            accountUsername: data.accountUsername.replace(/^@/, ""),
            accountEmail: data.accountEmail?.trim() || null,
            encryptedCredentialRef: secretId,
            accountOwnershipType: data.accountType,
          },
        });
        accountId = updatedAcc.id;
      } else {
        const createdAcc = await tx.campaignInstagramAccount.create({
          data: {
            campaignId: campaign.id,
            accountUsername: data.accountUsername.replace(/^@/, ""),
            accountEmail: data.accountEmail?.trim() || null,
            encryptedCredentialRef: secretId,
            accountOwnershipType: data.accountType,
            authorizationStatus: "PENDING",
          },
        });
        accountId = createdAcc.id;
      }

      if (data.accountPassword && data.accountPassword.trim().length > 0) {
        await tx.credentialAccessLog.create({
          data: {
            campaignAccountId: accountId,
            moderatorId: req.user!.userId,
            accessType: existing?.campaignAccountId ? "ROTATE" : "CREATE",
            ipAddress: ip,
          },
        });
      }

      const appPayload = {
        discordUsername: data.discordUsername.trim(),
        instagramUsername: data.instagramUsername.replace(/^@/, "").trim(),
        instagramProfileUrl: normalizeProfileUrl(data.instagramProfileUrl),
        campaignAccountId: accountId,
        accountType: data.accountType,
        authorizationConfirmed: data.authorizationConfirmed,
        applicationStatus: "SUBMITTED",
        verificationStatus: "PENDING",
        submittedAt: new Date(),
      };

      const appRecord = existing
        ? await tx.clipperApplication.update({
            where: { id: existing.id },
            data: appPayload,
          })
        : await tx.clipperApplication.create({
            data: {
              referenceCode: await generateNextApplicationRef(tx),
              userId: req.user!.userId,
              campaignId: campaign.id,
              ...appPayload,
            },
          });

      await tx.clipperApplicationAuditLog.create({
        data: {
          applicationId: appRecord.id,
          actorId: req.user!.userId,
          action: existing ? "APPLICATION_RESUBMITTED" : "APPLICATION_SUBMITTED",
          previousStatus: existing?.applicationStatus || null,
          newStatus: "SUBMITTED",
        },
      });

      return appRecord;
    });

    // Optional Discord ticket creation (NEVER sends passwords or vault secrets)
    const ticket = await createClipperOnboardingTicket({
      applicationId: saved.id,
      referenceCode: saved.referenceCode,
      campaignTitle: campaign.title,
      discordUsername: saved.discordUsername,
      instagramUsername: saved.instagramUsername,
    });

    const finalApp = await prisma.clipperApplication.update({
      where: { id: saved.id },
      data: {
        discordTicketId: ticket.ticketId,
        discordTicketUrl: ticket.ticketUrl,
        discordTicketStatus: ticket.ticketStatus,
      },
      include: {
        campaign: { select: { id: true, title: true, slug: true, brandName: true } },
        campaignAccount: true,
      },
    });

    await logAccountActivity({
      userId: req.user.userId,
      creatorCode,
      action: "CLIPPER_APPLICATION_SUBMITTED",
      campaignId: campaign.id,
      details: { referenceCode: finalApp.referenceCode, campaignTitle: campaign.title },
      req,
    });

    void notifyAllAdmins({
      eventType: "CAMPAIGN_APPLICATION",
      priority: "NORMAL",
      title: "New Campaign Application",
      message: `${finalApp.instagramUsername || finalApp.discordUsername} has applied to join ${campaign.title}.`,
      destinationUrl: `/admin/clipper-applications?applicationId=${finalApp.id}`,
      relatedId: finalApp.id,
      idempotencyKey: `clipper-app-${finalApp.id}`,
    });

    res.status(201).json({
      success: true,
      message: "Your Clipper Application Has Been Submitted",
      data: sanitizeApplication(finalApp),
      discordInviteUrl: DEFAULT_CLIPPER_DISCORD_URL,
      ticketCreated: ticket.created,
    });
  } catch (err) {
    next(err);
  }
}

export async function getClipperApplicationForCampaign(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const { campaignId } = req.params;
  const campaign = await prisma.campaign.findFirst({
    where: { OR: [{ id: campaignId }, { slug: campaignId }] },
    select: { id: true, title: true, slug: true, status: true },
  });

  if (!campaign) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign not found" } });
    return;
  }

  const [application, membership] = await Promise.all([
    prisma.clipperApplication.findUnique({
      where: { userId_campaignId: { userId: req.user.userId, campaignId: campaign.id } },
      include: { campaignAccount: true },
    }),
    prisma.campaignMembership.findUnique({
      where: { campaignId_userId: { campaignId: campaign.id, userId: req.user.userId } },
    }),
  ]);

  res.json({
    success: true,
    data: {
      campaign,
      application: sanitizeApplication(application),
      membership,
      discordInviteUrl: DEFAULT_CLIPPER_DISCORD_URL,
    },
  });
}

// Strict Server-Side Join Gate: ONLY APPROVED applications can create a CampaignMembership
export async function joinApprovedCampaignMembership(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
      return;
    }

    const { campaignId } = req.params;
    const campaign = await prisma.campaign.findFirst({
      where: { OR: [{ id: campaignId }, { slug: campaignId }] },
    });

    if (!campaign) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign not found" } });
      return;
    }

    if (campaign.status !== "ACTIVE") {
      res.status(400).json({
        success: false,
        error: { code: "CAMPAIGN_INACTIVE", message: "This campaign is not currently active." },
      });
      return;
    }

    const application = await prisma.clipperApplication.findUnique({
      where: { userId_campaignId: { userId: req.user.userId, campaignId: campaign.id } },
    });

    if (!application) {
      res.status(403).json({
        success: false,
        error: {
          code: "ONBOARDING_REQUIRED",
          message: "You must link your account and complete clipper verification before joining this campaign.",
        },
      });
      return;
    }

    if (application.applicationStatus !== "APPROVED") {
      res.status(403).json({
        success: false,
        error: {
          code: "APPROVAL_REQUIRED",
          message: `Your application status is ${application.applicationStatus}. Moderator approval is required before joining this campaign.`,
        },
      });
      return;
    }

    const existingMembership = await prisma.campaignMembership.findUnique({
      where: { campaignId_userId: { campaignId: campaign.id, userId: req.user.userId } },
    });

    if (existingMembership && existingMembership.membershipStatus === "ACTIVE") {
      res.json({
        success: true,
        message: "Already joined this campaign.",
        data: existingMembership,
      });
      return;
    }

    const membership = existingMembership
      ? await prisma.campaignMembership.update({
          where: { id: existingMembership.id },
          data: { membershipStatus: "ACTIVE", joinedAt: new Date() },
        })
      : await prisma.campaignMembership.create({
          data: {
            campaignId: campaign.id,
            userId: req.user.userId,
            applicationId: application.id,
            membershipStatus: "ACTIVE",
          },
        });

    await prisma.clipperApplicationAuditLog.create({
      data: {
        applicationId: application.id,
        actorId: req.user.userId,
        action: "CAMPAIGN_MEMBERSHIP_JOINED",
        previousStatus: application.applicationStatus,
        newStatus: "ACTIVE_MEMBER",
      },
    });

    const creatorCode = await ensureCreatorProfileAndCode(req.user.userId);
    await logAccountActivity({
      userId: req.user.userId,
      creatorCode,
      action: "CAMPAIGN_JOINED",
      campaignId: campaign.id,
      details: { campaignTitle: campaign.title, membershipId: membership.id },
      req,
    });

    res.status(201).json({
      success: true,
      message: "Successfully joined campaign!",
      data: membership,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyClipperApplications(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const apps = await prisma.clipperApplication.findMany({
    where: { userId: req.user.userId },
    orderBy: { submittedAt: "desc" },
    include: {
      campaign: {
        select: {
          id: true,
          title: true,
          slug: true,
          brandName: true,
          coverImage: true,
          status: true,
          rewardRateCpm: true,
        },
      },
      campaignAccount: true,
      membership: true,
    },
  });

  res.json({ success: true, data: apps.map(sanitizeApplication) });
}

export async function getMyClipperApplicationById(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const { applicationId } = req.params;
  const app = await prisma.clipperApplication.findUnique({
    where: { id: applicationId },
    include: {
      campaign: true,
      campaignAccount: true,
      membership: true,
      auditLogs: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!app) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
    return;
  }

  if (app.userId !== req.user.userId) {
    res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Access denied" } });
    return;
  }

  res.json({ success: true, data: sanitizeApplication(app) });
}

export async function updateMyClipperApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
      return;
    }

    const { applicationId } = req.params;
    const existing = await prisma.clipperApplication.findUnique({
      where: { id: applicationId },
      include: { campaignAccount: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    if (existing.userId !== req.user.userId) {
      res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Access denied" } });
      return;
    }
    if (!["INCOMPLETE", "ADDITIONAL_INFO_REQUIRED"].includes(existing.applicationStatus)) {
      res.status(400).json({
        success: false,
        error: {
          code: "LOCKED",
          message: `Application cannot be edited while status is ${existing.applicationStatus}.`,
        },
      });
      return;
    }

    const data = clipperApplicationUpdateSchema.parse(req.body);
    const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;

    const updated = await prisma.$transaction(async (tx) => {
      if (existing.campaignAccountId && (data.accountUsername || data.accountEmail !== undefined || data.accountPassword)) {
        let secretRef = existing.campaignAccount?.encryptedCredentialRef || null;
        if (data.accountPassword && data.accountPassword.trim().length > 0) {
          secretRef = await rotateVaultSecret(secretRef, data.accountPassword);
          await tx.credentialAccessLog.create({
            data: {
              campaignAccountId: existing.campaignAccountId,
              moderatorId: req.user!.userId,
              accessType: "ROTATE",
              ipAddress: ip,
            },
          });
        }

        await tx.campaignInstagramAccount.update({
          where: { id: existing.campaignAccountId },
          data: {
            accountUsername: data.accountUsername
              ? data.accountUsername.replace(/^@/, "")
              : undefined,
            accountEmail: data.accountEmail !== undefined ? data.accountEmail || null : undefined,
            encryptedCredentialRef: secretRef,
            accountOwnershipType: data.accountType,
          },
        });
      }

      const rec = await tx.clipperApplication.update({
        where: { id: applicationId },
        data: {
          discordUsername: data.discordUsername?.trim(),
          instagramUsername: data.instagramUsername?.replace(/^@/, "").trim(),
          instagramProfileUrl: data.instagramProfileUrl
            ? normalizeProfileUrl(data.instagramProfileUrl)
            : undefined,
          accountType: data.accountType,
          authorizationConfirmed: data.authorizationConfirmed ?? existing.authorizationConfirmed,
          applicationStatus: "SUBMITTED",
          submittedAt: new Date(),
        },
        include: { campaignAccount: true, campaign: true },
      });

      await tx.clipperApplicationAuditLog.create({
        data: {
          applicationId,
          actorId: req.user!.userId,
          action: "APPLICATION_UPDATED_BY_CLIPPER",
          previousStatus: existing.applicationStatus,
          newStatus: "SUBMITTED",
        },
      });

      return rec;
    });

    res.json({ success: true, data: sanitizeApplication(updated) });
  } catch (err) {
    next(err);
  }
}

export async function withdrawMyClipperApplication(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const { applicationId } = req.params;
  const existing = await prisma.clipperApplication.findUnique({ where: { id: applicationId } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
    return;
  }
  if (existing.userId !== req.user.userId) {
    res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Access denied" } });
    return;
  }

  const updated = await prisma.clipperApplication.update({
    where: { id: applicationId },
    data: { applicationStatus: "WITHDRAWN" },
  });

  await prisma.clipperApplicationAuditLog.create({
    data: {
      applicationId,
      actorId: req.user.userId,
      action: "APPLICATION_WITHDRAWN",
      previousStatus: existing.applicationStatus,
      newStatus: "WITHDRAWN",
    },
  });

  res.json({ success: true, data: updated });
}

export async function getMyClipperDashboard(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const [memberships, applications, submissions, notifications] = await Promise.all([
    prisma.campaignMembership.findMany({
      where: { userId: req.user.userId, membershipStatus: "ACTIVE" },
      orderBy: { joinedAt: "desc" },
      include: {
        campaign: true,
        application: {
          select: {
            id: true,
            referenceCode: true,
            applicationStatus: true,
            verificationStatus: true,
            discordUsername: true,
            instagramUsername: true,
          },
        },
      },
    }),
    prisma.clipperApplication.findMany({
      where: { userId: req.user.userId },
      orderBy: { submittedAt: "desc" },
      include: {
        campaign: {
          select: { id: true, title: true, slug: true, brandName: true, coverImage: true, status: true, rewardRateCpm: true },
        },
        campaignAccount: true,
        membership: true,
      },
    }),
    prisma.contentSubmission.findMany({
      where: { creatorId: req.user.userId },
      orderBy: { submittedAt: "desc" },
      include: { campaign: { select: { id: true, title: true, slug: true, rewardRateCpm: true } } },
    }),
    prisma.notification.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const formattedMemberships = memberships.map((m) => {
    let parsedBrief: any = {};
    let parsedRules: any = [];
    try {
      parsedBrief = typeof m.campaign.brief === "string" ? JSON.parse(m.campaign.brief || "{}") : m.campaign.brief;
    } catch {}
    try {
      parsedRules = typeof m.campaign.rules === "string" ? JSON.parse(m.campaign.rules || "[]") : m.campaign.rules;
    } catch {}

    return {
      ...m,
      campaign: {
        ...m.campaign,
        brief: parsedBrief,
        rules: parsedRules,
        audio: parsedBrief?.audio || null,
      },
    };
  });

  res.json({
    success: true,
    data: {
      memberships: formattedMemberships,
      applications: applications.map(sanitizeApplication),
      submissions,
      notifications,
    },
  });
}

// ============================================================================
// ADMIN ENDPOINTS — CLIPPER APPLICATIONS
// ============================================================================

export async function getAdminClipperApplications(req: Request, res: Response): Promise<void> {
  const {
    search = "",
    campaignId = "ALL",
    status = "ALL",
    sortBy = "newest",
    page = "1",
    limit = "20",
  } = req.query;

  const pageNum = Math.max(1, parseInt(page as string) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit as string) || 20));
  const skip = (pageNum - 1) * limitNum;

  const where: any = {};
  if (campaignId && typeof campaignId === "string" && campaignId !== "ALL") {
    where.campaignId = campaignId;
  }
  if (status && typeof status === "string" && status !== "ALL") {
    where.applicationStatus = status;
  }
  if (search && typeof search === "string" && search.trim() !== "") {
    const q = search.trim();
    where.OR = [
      { referenceCode: { contains: q } },
      { discordUsername: { contains: q } },
      { instagramUsername: { contains: q } },
      { user: { email: { contains: q } } },
      { user: { creatorProfile: { displayName: { contains: q } } } },
      { user: { creatorProfile: { creatorCode: { contains: q } } } },
      { campaign: { title: { contains: q } } },
    ];
  }

  let orderBy: any = { submittedAt: "desc" };
  if (sortBy === "oldest") orderBy = { submittedAt: "asc" };
  else if (sortBy === "status") orderBy = { applicationStatus: "asc" };

  const [totalCount, items, allStatuses] = await Promise.all([
    prisma.clipperApplication.count({ where }),
    prisma.clipperApplication.findMany({
      where,
      orderBy,
      skip,
      take: limitNum,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            creatorProfile: { select: { creatorCode: true, fullName: true, displayName: true } },
          },
        },
        campaign: { select: { id: true, title: true, slug: true, brandName: true, status: true, rewardRateCpm: true } },
        campaignAccount: true,
        membership: true,
      },
    }),
    prisma.clipperApplication.groupBy({
      by: ["applicationStatus"],
      _count: { _all: true },
    }),
  ]);

  const statCounts: Record<string, number> = {};
  let totalApplications = 0;
  for (const row of allStatuses) {
    statCounts[row.applicationStatus] = row._count._all;
    totalApplications += row._count._all;
  }

  res.json({
    success: true,
    stats: {
      total: totalApplications,
      submitted: statCounts["SUBMITTED"] || 0,
      pendingVerification: statCounts["VERIFICATION_PENDING"] || 0,
      underReview: statCounts["UNDER_REVIEW"] || 0,
      approved: statCounts["APPROVED"] || 0,
      rejected: statCounts["REJECTED"] || 0,
    },
    data: items.map(sanitizeApplication),
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
    },
  });
}

export async function getAdminClipperApplicationById(req: Request, res: Response): Promise<void> {
  const { applicationId } = req.params;

  const app = await prisma.clipperApplication.findUnique({
    where: { id: applicationId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          status: true,
          createdAt: true,
          creatorProfile: { select: { creatorCode: true, fullName: true, displayName: true, handle: true } },
        },
      },
      campaign: {
        select: {
          id: true,
          title: true,
          slug: true,
          brandName: true,
          status: true,
          rewardRateCpm: true,
          startDate: true,
          endDate: true,
        },
      },
      campaignAccount: {
        include: {
          accessLogs: { orderBy: { accessedAt: "desc" }, take: 15 },
        },
      },
      auditLogs: { orderBy: { createdAt: "desc" } },
      membership: true,
    },
  });

  if (!app) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
    return;
  }

  res.json({ success: true, data: sanitizeApplication(app) });
}

async function applyAdminStatusTransition(params: {
  req: Request;
  applicationId: string;
  newStatus: string;
  verificationStatus?: string;
  moderatorNotes?: string;
  rejectionReason?: string;
  actionName: string;
}) {
  const { req, applicationId, newStatus, verificationStatus, moderatorNotes, rejectionReason, actionName } = params;
  const existing = await prisma.clipperApplication.findUnique({
    where: { id: applicationId },
    include: { campaign: { select: { id: true, title: true } } },
  });

  if (!existing) return null;

  const updated = await prisma.clipperApplication.update({
    where: { id: applicationId },
    data: {
      applicationStatus: newStatus,
      verificationStatus: verificationStatus ?? existing.verificationStatus,
      moderatorNotes: moderatorNotes !== undefined ? moderatorNotes : existing.moderatorNotes,
      rejectionReason: rejectionReason !== undefined ? rejectionReason : existing.rejectionReason,
      reviewedAt: new Date(),
    },
    include: { campaignAccount: true, membership: true },
  });

  await prisma.clipperApplicationAuditLog.create({
    data: {
      applicationId,
      actorId: req.user?.userId || "admin",
      action: actionName,
      previousStatus: existing.applicationStatus,
      newStatus,
      notes: moderatorNotes || rejectionReason || null,
    },
  });

  // Notify clipper in DB notifications
  await prisma.notification.create({
    data: {
      userId: existing.userId,
      title: `Clipper Application: ${newStatus.replace(/_/g, " ")}`,
      message:
        newStatus === "APPROVED"
          ? `Your application (${existing.referenceCode}) for "${existing.campaign.title}" has been approved. You can now click Join Campaign.`
          : `Your application (${existing.referenceCode}) for "${existing.campaign.title}" status changed to ${newStatus.replace(/_/g, " ")}.`,
      type: "CAMPAIGN",
      link: "/profile",
    },
  }).catch(() => null);

  if (req.user) {
    await logAdminActivity({
      adminId: req.user.userId,
      action: actionName,
      targetResource: "CLIPPER_APPLICATION",
      targetId: applicationId,
      previousValue: { status: existing.applicationStatus },
      newValue: { status: newStatus, notes: moderatorNotes || rejectionReason },
      req,
    });
  }

  return sanitizeApplication(updated);
}

export async function updateAdminClipperApplicationStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { applicationId } = req.params;
    const data = adminClipperStatusSchema.parse(req.body);
    const updated = await applyAdminStatusTransition({
      req,
      applicationId,
      newStatus: data.applicationStatus,
      verificationStatus: data.verificationStatus,
      moderatorNotes: data.moderatorNotes,
      rejectionReason: data.rejectionReason,
      actionName: `STATUS_${data.applicationStatus}`,
    });
    if (!updated) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function approveAdminClipperApplication(req: Request, res: Response): Promise<void> {
  const { applicationId } = req.params;
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : undefined;
  const existing = await prisma.clipperApplication.findUnique({ where: { id: applicationId } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
    return;
  }
  if (existing.campaignAccountId) {
    await prisma.campaignInstagramAccount.update({
      where: { id: existing.campaignAccountId },
      data: { authorizationStatus: "VERIFIED" },
    });
  }
  const updated = await applyAdminStatusTransition({
    req,
    applicationId,
    newStatus: "APPROVED",
    verificationStatus: "VERIFIED",
    moderatorNotes: notes,
    actionName: "APPLICATION_APPROVED",
  });
  res.json({ success: true, message: "Application approved", data: updated });
}

export async function rejectAdminClipperApplication(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { applicationId } = req.params;
    const { notes } = adminClipperActionNotesSchema.parse(req.body);
    const updated = await applyAdminStatusTransition({
      req,
      applicationId,
      newStatus: "REJECTED",
      verificationStatus: "FAILED",
      rejectionReason: notes,
      actionName: "APPLICATION_REJECTED",
    });
    if (!updated) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    res.json({ success: true, message: "Application rejected", data: updated });
  } catch (err) {
    next(err);
  }
}

export async function requestInfoAdminClipperApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { applicationId } = req.params;
    const { notes } = adminClipperActionNotesSchema.parse(req.body);
    const updated = await applyAdminStatusTransition({
      req,
      applicationId,
      newStatus: "ADDITIONAL_INFO_REQUIRED",
      moderatorNotes: notes,
      actionName: "ADDITIONAL_INFO_REQUESTED",
    });
    if (!updated) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    res.json({ success: true, message: "Additional information requested", data: updated });
  } catch (err) {
    next(err);
  }
}

export async function assignModeratorAdminClipperApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { applicationId } = req.params;
    const { moderatorId } = adminAssignModeratorSchema.parse(req.body);
    const existing = await prisma.clipperApplication.findUnique({ where: { id: applicationId } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    const updated = await prisma.clipperApplication.update({
      where: { id: applicationId },
      data: { assignedModeratorId: moderatorId },
    });
    if (existing.campaignAccountId) {
      await prisma.campaignInstagramAccount.update({
        where: { id: existing.campaignAccountId },
        data: { assignedModeratorId: moderatorId },
      });
    }
    await prisma.clipperApplicationAuditLog.create({
      data: {
        applicationId,
        actorId: req.user?.userId || "admin",
        action: "MODERATOR_ASSIGNED",
        notes: `Assigned moderator: ${moderatorId}`,
      },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function addNotesAdminClipperApplication(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { applicationId } = req.params;
    const { notes } = adminClipperActionNotesSchema.parse(req.body);
    const existing = await prisma.clipperApplication.findUnique({ where: { id: applicationId } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
      return;
    }
    const updated = await prisma.clipperApplication.update({
      where: { id: applicationId },
      data: { moderatorNotes: notes },
    });
    await prisma.clipperApplicationAuditLog.create({
      data: {
        applicationId,
        actorId: req.user?.userId || "admin",
        action: "MODERATOR_NOTES_UPDATED",
        notes,
      },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function verifyAccountAdminClipperApplication(req: Request, res: Response): Promise<void> {
  const { applicationId } = req.params;
  const existing = await prisma.clipperApplication.findUnique({ where: { id: applicationId } });
  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Application not found" } });
    return;
  }
  if (existing.campaignAccountId) {
    await prisma.campaignInstagramAccount.update({
      where: { id: existing.campaignAccountId },
      data: { authorizationStatus: "VERIFIED" },
    });
  }
  const updated = await prisma.clipperApplication.update({
    where: { id: applicationId },
    data: { verificationStatus: "VERIFIED" },
    include: { campaignAccount: true },
  });
  await prisma.clipperApplicationAuditLog.create({
    data: {
      applicationId,
      actorId: req.user?.userId || "admin",
      action: "ACCOUNT_MARKED_VERIFIED",
    },
  });
  res.json({ success: true, data: sanitizeApplication(updated) });
}

// ============================================================================
// ADMIN ENDPOINTS — CAMPAIGN INSTAGRAM ACCOUNTS & CREDENTIAL VAULT
// ============================================================================

export async function getAdminCampaignAccounts(req: Request, res: Response): Promise<void> {
  const accounts = await prisma.campaignInstagramAccount.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      campaign: { select: { id: true, title: true, slug: true } },
      accessLogs: { orderBy: { accessedAt: "desc" }, take: 5 },
    },
  });
  res.json({ success: true, data: accounts.map(sanitizeCampaignAccount) });
}

export async function createAdminCampaignAccount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = campaignAccountCreateSchema.parse(req.body);
    const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;
    const secretRef = data.password ? await createVaultSecret(data.password) : null;

    const created = await prisma.campaignInstagramAccount.create({
      data: {
        campaignId: data.campaignId,
        accountUsername: data.accountUsername.replace(/^@/, ""),
        accountEmail: data.accountEmail || null,
        encryptedCredentialRef: secretRef,
        accountOwnershipType: data.accountOwnershipType,
        authorizationStatus: data.authorizationStatus,
        assignedModeratorId: data.assignedModeratorId || null,
      },
    });

    if (secretRef && req.user) {
      await recordCredentialAccess({
        campaignAccountId: created.id,
        moderatorId: req.user.userId,
        accessType: "CREATE",
        ipAddress: ip,
      });
    }

    res.status(201).json({ success: true, data: sanitizeCampaignAccount(created) });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminCampaignAccount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { accountId } = req.params;
    const data = campaignAccountUpdateSchema.parse(req.body);
    const existing = await prisma.campaignInstagramAccount.findUnique({ where: { id: accountId } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign account not found" } });
      return;
    }

    const updated = await prisma.campaignInstagramAccount.update({
      where: { id: accountId },
      data: {
        accountUsername: data.accountUsername ? data.accountUsername.replace(/^@/, "") : undefined,
        accountEmail: data.accountEmail !== undefined ? data.accountEmail || null : undefined,
        accountOwnershipType: data.accountOwnershipType,
        authorizationStatus: data.authorizationStatus,
        assignedModeratorId: data.assignedModeratorId,
      },
    });
    res.json({ success: true, data: sanitizeCampaignAccount(updated) });
  } catch (err) {
    next(err);
  }
}

export async function rotateCampaignAccountCredential(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { accountId } = req.params;
    const { newPassword } = credentialRotateSchema.parse(req.body);
    const existing = await prisma.campaignInstagramAccount.findUnique({ where: { id: accountId } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign account not found" } });
      return;
    }

    const secretRef = await rotateVaultSecret(existing.encryptedCredentialRef, newPassword);
    await prisma.campaignInstagramAccount.update({
      where: { id: accountId },
      data: { encryptedCredentialRef: secretRef },
    });

    const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;
    if (req.user) {
      await recordCredentialAccess({
        campaignAccountId: accountId,
        moderatorId: req.user.userId,
        accessType: "ROTATE",
        ipAddress: ip,
      });
    }

    res.json({ success: true, message: "Credential rotated securely in vault" });
  } catch (err) {
    next(err);
  }
}

export async function revealCampaignAccountCredential(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { accountId } = req.params;
    const { adminPassword } = credentialRevealSchema.parse(req.body || {});

    if (adminPassword) {
      const isFreshVerified = await verifyFreshAdminPassword(req, adminPassword);
      if (!isFreshVerified) {
        res.status(401).json({
          success: false,
          error: { code: "FRESH_AUTH_FAILED", message: "Fresh administrator password verification failed." },
        });
        return;
      }
    }

    const account = await prisma.campaignInstagramAccount.findUnique({
      where: { id: accountId },
      include: { vaultSecret: true },
    });
    if (!account || !account.vaultSecret) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Stored credential not found" } });
      return;
    }

    const plaintext = decryptCredential({
      ciphertext: account.vaultSecret.ciphertext,
      iv: account.vaultSecret.iv,
      authTag: account.vaultSecret.authTag,
    });

    const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;
    if (req.user) {
      await recordCredentialAccess({
        campaignAccountId: accountId,
        moderatorId: req.user.userId,
        accessType: "REVEAL",
        ipAddress: ip,
      });
      await logAdminActivity({
        adminId: req.user.userId,
        action: "VAULT_CREDENTIAL_REVEALED",
        targetResource: "CAMPAIGN_INSTAGRAM_ACCOUNT",
        targetId: accountId,
        req,
      });
    }

    res.json({
      success: true,
      data: {
        accountUsername: account.accountUsername,
        accountEmail: account.accountEmail,
        password: plaintext,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteCampaignAccountCredential(req: Request, res: Response): Promise<void> {
  const { accountId } = req.params;
  const account = await prisma.campaignInstagramAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Campaign account not found" } });
    return;
  }

  if (account.encryptedCredentialRef) {
    const refId = account.encryptedCredentialRef;
    await prisma.campaignInstagramAccount.update({
      where: { id: accountId },
      data: { encryptedCredentialRef: null },
    });
    await prisma.credentialVaultSecret.deleteMany({ where: { id: refId } });
  }

  const ip = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || null;
  if (req.user) {
    await recordCredentialAccess({
      campaignAccountId: accountId,
      moderatorId: req.user.userId,
      accessType: "DELETE",
      ipAddress: ip,
    });
  }

  res.json({ success: true, message: "Stored credential permanently deleted from vault" });
}
