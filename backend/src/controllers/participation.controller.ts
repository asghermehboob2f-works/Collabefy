import { Request, Response, NextFunction } from "express";
import { prisma } from "../database/prisma.js";
import {
  joinCampaignSchema,
  updateParticipationLinksSchema,
  adminUpdateParticipationStatusSchema,
} from "../validators/participation.validator.js";
import { ensureCreatorProfileAndCode, logAccountActivity } from "../utils/creatorId.js";
import { logAdminActivity } from "../middleware/auditLogger.js";

function normalizeUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function normalizeParticipationStatus(status: string): string {
  if (status === "PENDING") return "PENDING_REVIEW";
  return status;
}

// 1. Creator: Join a Campaign with campaign-specific social media links
export async function joinCampaign(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Please sign in to join a campaign." },
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: { creatorProfile: true },
    });

    if (!user || user.status === "SUSPENDED") {
      res.status(403).json({
        success: false,
        error: { code: "ACCOUNT_RESTRICTED", message: "Your account is currently restricted from joining campaigns." },
      });
      return;
    }

    const data = joinCampaignSchema.parse(req.body);

    const campaign = await prisma.campaign.findUnique({
      where: { id: data.campaignId },
    });

    if (!campaign) {
      res.status(404).json({
        success: false,
        error: { code: "CAMPAIGN_NOT_FOUND", message: "Campaign not found." },
      });
      return;
    }

    if (campaign.status !== "ACTIVE") {
      res.status(400).json({
        success: false,
        error: { code: "CAMPAIGN_NOT_ACTIVE", message: `This campaign is currently ${campaign.status} and not accepting new joins.` },
      });
      return;
    }

    // Strict rule: Website Account -> Social Media Account Linking (Approved) -> Campaign Joining
    const clipperApp = await prisma.clipperApplication.findUnique({
      where: {
        userId_campaignId: {
          userId: user.id,
          campaignId: campaign.id,
        },
      },
    });
    if (!clipperApp || clipperApp.applicationStatus !== "APPROVED") {
      res.status(403).json({
        success: false,
        error: {
          code: "SOCIAL_ACCOUNT_NOT_APPROVED",
          message: "You must link your social media account and receive approval before joining this campaign.",
        },
      });
      return;
    }

    // Always derive Creator ID & identity server-side
    const creatorCode =
      user.creatorProfile?.creatorCode || (await ensureCreatorProfileAndCode(user.id));
    const creatorName =
      data.creatorName?.trim() ||
      user.creatorProfile?.displayName ||
      user.username ||
      user.email.split("@")[0];

    const existing = await prisma.campaignApplication.findUnique({
      where: {
        campaignId_creatorId: {
          campaignId: campaign.id,
          creatorId: user.id,
        },
      },
    });

    if (existing && existing.status !== "WITHDRAWN") {
      res.status(409).json({
        success: false,
        error: {
          code: "ALREADY_JOINED",
          message: "Already Joined: You have already joined this campaign.",
        },
        data: existing,
      });
      return;
    }

    const linkPayload = {
      creatorCode,
      creatorName,
      instagramUrl: normalizeUrl(data.instagramUrl),
      youtubeUrl: normalizeUrl(data.youtubeUrl),
      tiktokUrl: normalizeUrl(data.tiktokUrl),
      otherPlatform: data.otherPlatform?.trim() || null,
      otherPlatformUrl: normalizeUrl(data.otherPlatformUrl),
      additionalInfo: data.additionalInfo?.trim() || null,
      pitchText: data.additionalInfo?.trim() || null,
      status: "PENDING_REVIEW",
    };

    const participation = existing
      ? await prisma.campaignApplication.update({
          where: { id: existing.id },
          data: {
            ...linkPayload,
            appliedAt: new Date(),
            reviewedAt: null,
            reviewedBy: null,
          },
          include: {
            campaign: {
              select: { id: true, title: true, slug: true, brandName: true, coverImage: true, status: true },
            },
          },
        })
      : await prisma.campaignApplication.create({
          data: {
            campaignId: campaign.id,
            creatorId: user.id,
            ...linkPayload,
          },
          include: {
            campaign: {
              select: { id: true, title: true, slug: true, brandName: true, coverImage: true, status: true },
            },
          },
        });

    await logAccountActivity({
      userId: user.id,
      creatorCode,
      action: "CAMPAIGN_JOINED",
      campaignId: campaign.id,
      participationId: participation.id,
      details: {
        campaignTitle: campaign.title,
        instagramUrl: participation.instagramUrl,
        youtubeUrl: participation.youtubeUrl,
        tiktokUrl: participation.tiktokUrl,
        otherPlatformUrl: participation.otherPlatformUrl,
      },
      req,
    });

    res.status(201).json({
      success: true,
      message: "Successfully joined campaign!",
      data: participation,
    });
  } catch (err) {
    next(err);
  }
}

// 2. Creator: Get all my joined campaigns
export async function getMyParticipations(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const participations = await prisma.campaignApplication.findMany({
    where: { creatorId: req.user.userId },
    orderBy: { appliedAt: "desc" },
    include: {
      campaign: {
        select: {
          id: true,
          title: true,
          slug: true,
          brandName: true,
          brandLogoUrl: true,
          coverImage: true,
          status: true,
          rewardRateCpm: true,
          platforms: true,
          endDate: true,
        },
      },
    },
  });

  const normalized = participations.map((p) => ({
    ...p,
    status: normalizeParticipationStatus(p.status),
  }));

  res.json({ success: true, data: normalized });
}

// 3. Creator: Check participation status for a specific campaign
export async function checkCampaignParticipation(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const { campaignId } = req.params;
  const participation = await prisma.campaignApplication.findUnique({
    where: {
      campaignId_creatorId: {
        campaignId,
        creatorId: req.user.userId,
      },
    },
  });

  const isJoined = Boolean(participation && participation.status !== "WITHDRAWN");
  res.json({
    success: true,
    data: {
      joined: isJoined,
      participation: participation
        ? { ...participation, status: normalizeParticipationStatus(participation.status) }
        : null,
    },
  });
}

// 4. Creator: Update social media links for a specific joined campaign
export async function updateMyParticipationLinks(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
      return;
    }

    const { id } = req.params;
    const existing = await prisma.campaignApplication.findUnique({
      where: { id },
      include: { campaign: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Participation record not found" } });
      return;
    }

    // Strict ownership enforcement
    if (existing.creatorId !== req.user.userId) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You do not have permission to modify another creator's participation." },
      });
      return;
    }

    // Respect campaign/participation lifecycle rules
    if (["COMPLETED", "ARCHIVED", "CANCELLED"].includes(existing.campaign.status)) {
      res.status(400).json({
        success: false,
        error: { code: "CAMPAIGN_LOCKED", message: "Cannot update links because this campaign has ended." },
      });
      return;
    }

    if (["REJECTED", "COMPLETED", "WITHDRAWN"].includes(existing.status)) {
      res.status(400).json({
        success: false,
        error: { code: "PARTICIPATION_LOCKED", message: `Cannot update links while status is ${existing.status}.` },
      });
      return;
    }

    const data = updateParticipationLinksSchema.parse(req.body);

    const updated = await prisma.campaignApplication.update({
      where: { id },
      data: {
        instagramUrl: normalizeUrl(data.instagramUrl),
        youtubeUrl: normalizeUrl(data.youtubeUrl),
        tiktokUrl: normalizeUrl(data.tiktokUrl),
        otherPlatform: data.otherPlatform?.trim() || null,
        otherPlatformUrl: normalizeUrl(data.otherPlatformUrl),
        additionalInfo: data.additionalInfo?.trim() || null,
      },
    });

    await logAccountActivity({
      userId: req.user.userId,
      creatorCode: existing.creatorCode,
      action: "CAMPAIGN_LINKS_UPDATED",
      campaignId: existing.campaignId,
      participationId: existing.id,
      details: {
        previous: {
          instagramUrl: existing.instagramUrl,
          youtubeUrl: existing.youtubeUrl,
          tiktokUrl: existing.tiktokUrl,
          otherPlatformUrl: existing.otherPlatformUrl,
        },
        updated: {
          instagramUrl: updated.instagramUrl,
          youtubeUrl: updated.youtubeUrl,
          tiktokUrl: updated.tiktokUrl,
          otherPlatformUrl: updated.otherPlatformUrl,
        },
      },
      req,
    });

    res.json({ success: true, message: "Campaign social links updated.", data: updated });
  } catch (err) {
    next(err);
  }
}

// 5. Creator: Withdraw from a campaign
export async function withdrawParticipation(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    return;
  }

  const { id } = req.params;
  const existing = await prisma.campaignApplication.findUnique({ where: { id } });

  if (!existing) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Participation not found" } });
    return;
  }

  if (existing.creatorId !== req.user.userId) {
    res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Forbidden" } });
    return;
  }

  if (existing.status === "COMPLETED") {
    res.status(400).json({ success: false, error: { code: "CANNOT_WITHDRAW", message: "Completed participations cannot be withdrawn." } });
    return;
  }

  const updated = await prisma.campaignApplication.update({
    where: { id },
    data: { status: "WITHDRAWN" },
  });

  await logAccountActivity({
    userId: req.user.userId,
    creatorCode: existing.creatorCode,
    action: "CAMPAIGN_WITHDRAWN",
    campaignId: existing.campaignId,
    participationId: existing.id,
    req,
  });

  res.json({ success: true, message: "Participation withdrawn.", data: updated });
}

// 6. Admin: List all Campaign Participants with search, filters, sorting, and pagination
export async function getAdminParticipations(req: Request, res: Response): Promise<void> {
  const {
    page = "1",
    limit = "20",
    search = "",
    campaignId = "ALL",
    status = "ALL",
    dateFrom,
    dateTo,
    sortBy = "newest",
  } = req.query;

  const pageNum = Math.max(1, parseInt(page as string) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit as string) || 20));
  const skip = (pageNum - 1) * limitNum;

  const where: any = {};

  if (campaignId && typeof campaignId === "string" && campaignId !== "ALL") {
    where.campaignId = campaignId;
  }

  if (status && typeof status === "string" && status !== "ALL") {
    if (status === "PENDING_REVIEW") {
      where.status = { in: ["PENDING_REVIEW", "PENDING"] };
    } else {
      where.status = status;
    }
  }

  if (dateFrom || dateTo) {
    where.appliedAt = {};
    if (dateFrom && typeof dateFrom === "string") {
      where.appliedAt.gte = new Date(dateFrom);
    }
    if (dateTo && typeof dateTo === "string") {
      where.appliedAt.lte = new Date(dateTo);
    }
  }

  if (search && typeof search === "string" && search.trim() !== "") {
    const q = search.trim();
    where.OR = [
      { creatorCode: { contains: q } },
      { creatorName: { contains: q } },
      { creator: { email: { contains: q } } },
      { creator: { creatorProfile: { creatorCode: { contains: q } } } },
      { creator: { creatorProfile: { displayName: { contains: q } } } },
      { creator: { creatorProfile: { fullName: { contains: q } } } },
      { campaign: { title: { contains: q } } },
    ];
  }

  let orderBy: any = { appliedAt: "desc" };
  if (sortBy === "oldest") orderBy = { appliedAt: "asc" };
  else if (sortBy === "status") orderBy = { status: "asc" };

  const [totalCount, participations] = await Promise.all([
    prisma.campaignApplication.count({ where }),
    prisma.campaignApplication.findMany({
      where,
      orderBy,
      skip,
      take: limitNum,
      include: {
        campaign: {
          select: {
            id: true,
            title: true,
            slug: true,
            brandName: true,
            status: true,
          },
        },
        creator: {
          select: {
            id: true,
            email: true,
            username: true,
            status: true,
            creatorProfile: {
              select: {
                creatorCode: true,
                fullName: true,
                displayName: true,
                handle: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / limitNum));

  res.json({
    success: true,
    data: participations.map((p) => ({
      ...p,
      status: normalizeParticipationStatus(p.status),
    })),
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalCount,
      totalPages,
      hasMore: pageNum < totalPages,
    },
  });
}

// 7. Admin: Get single participation detail with activity history
export async function getAdminParticipationById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  const participation = await prisma.campaignApplication.findUnique({
    where: { id },
    include: {
      campaign: {
        select: {
          id: true,
          title: true,
          slug: true,
          brandName: true,
          status: true,
          rewardRateCpm: true,
          coverImage: true,
        },
      },
      creator: {
        select: {
          id: true,
          email: true,
          username: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
          creatorProfile: {
            select: {
              creatorCode: true,
              fullName: true,
              displayName: true,
              handle: true,
              isVerified: true,
            },
          },
        },
      },
    },
  });

  if (!participation) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Participation not found" } });
    return;
  }

  const activities = await prisma.accountActivity.findMany({
    where: {
      OR: [
        { participationId: participation.id },
        { userId: participation.creatorId, campaignId: participation.campaignId },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  res.json({
    success: true,
    data: {
      ...participation,
      status: normalizeParticipationStatus(participation.status),
      activities,
    },
  });
}

// 8. Admin: Update participation status
export async function updateAdminParticipationStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const data = adminUpdateParticipationStatusSchema.parse(req.body);

    const existing = await prisma.campaignApplication.findUnique({
      where: { id },
      include: { campaign: { select: { title: true } } },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Participation not found" } });
      return;
    }

    const updated = await prisma.campaignApplication.update({
      where: { id },
      data: {
        status: data.status,
        internalNotes: data.internalNotes !== undefined ? data.internalNotes : existing.internalNotes,
        reviewedAt: new Date(),
        reviewedBy: req.user?.userId || "admin",
      },
    });

    await logAccountActivity({
      userId: existing.creatorId,
      creatorCode: existing.creatorCode,
      action: "PARTICIPATION_STATUS_CHANGED",
      campaignId: existing.campaignId,
      participationId: existing.id,
      details: {
        campaignTitle: existing.campaign.title,
        previousStatus: existing.status,
        newStatus: data.status,
      },
      req,
    });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "UPDATE_PARTICIPATION_STATUS",
        targetResource: "CAMPAIGN_PARTICIPATION",
        targetId: id,
        previousValue: { status: existing.status },
        newValue: { status: data.status, internalNotes: data.internalNotes },
        req,
      });
    }

    res.json({
      success: true,
      message: `Participation status updated to ${data.status}`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
