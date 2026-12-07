import { Request, Response } from "express";
import { prisma } from "../database/prisma.js";
import { logAdminActivity } from "../middleware/auditLogger.js";
import { backfillExistingCreators, logAccountActivity } from "../utils/creatorId.js";

export async function getAdminCreators(req: Request, res: Response): Promise<void> {
  const {
    search,
    status,
    verified,
    participation = "ALL",
    dateRange = "ALL",
    sortBy = "newest",
    page = "1",
    limit = "25",
  } = req.query;

  // Ensure any legacy creators have permanent CLB-XXXXXX codes
  await backfillExistingCreators().catch(() => {});

  const pageNum = Math.max(1, parseInt(page as string) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit as string) || 25));
  const skip = (pageNum - 1) * limitNum;

  const where: any = {
    role: "CREATOR",
  };

  if (status && typeof status === "string" && status !== "ALL") {
    where.status = status;
  }

  if (verified && typeof verified === "string" && verified !== "ALL") {
    where.creatorProfile = {
      isVerified: verified === "true",
    };
  }

  if (participation === "JOINED") {
    where.applications = { some: {} };
  } else if (participation === "NOT_JOINED") {
    where.applications = { none: {} };
  }

  if (dateRange === "7d") {
    where.createdAt = { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
  } else if (dateRange === "30d") {
    where.createdAt = { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };
  }

  if (search && typeof search === "string" && search.trim() !== "") {
    const q = search.trim();
    where.OR = [
      { email: { contains: q } },
      { username: { contains: q } },
      { creatorProfile: { creatorCode: { contains: q } } },
      { creatorProfile: { fullName: { contains: q } } },
      { creatorProfile: { displayName: { contains: q } } },
      { creatorProfile: { handle: { contains: q } } },
    ];
  }

  let orderBy: any = { createdAt: "desc" };
  if (sortBy === "oldest") orderBy = { createdAt: "asc" };
  else if (sortBy === "lastLogin") orderBy = { lastLoginAt: "desc" };
  else if (sortBy === "campaigns") orderBy = { applications: { _count: "desc" } };

  const [totalCount, creators] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy,
      skip,
      take: limitNum,
      select: {
        id: true,
        email: true,
        username: true,
        status: true,
        isEmailVerified: true,
        createdAt: true,
        lastLoginAt: true,
        creatorProfile: true,
        _count: {
          select: {
            submissions: true,
            applications: true,
          },
        },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / limitNum));

  res.json({
    success: true,
    data: creators,
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalCount,
      totalPages,
      hasMore: pageNum < totalPages,
    },
  });
}

export async function getAdminCreatorDetail(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  const creator = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      username: true,
      role: true,
      status: true,
      isEmailVerified: true,
      createdAt: true,
      updatedAt: true,
      lastLoginAt: true,
      creatorProfile: true,
      submissions: {
        orderBy: { submittedAt: "desc" },
        include: { campaign: { select: { id: true, title: true, slug: true, rewardRateCpm: true } } },
      },
      applications: {
        orderBy: { appliedAt: "desc" },
        include: {
          campaign: {
            select: {
              id: true,
              title: true,
              slug: true,
              brandName: true,
              status: true,
              coverImage: true,
            },
          },
        },
      },
      ledgerEntries: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      withdrawals: {
        orderBy: { requestedAt: "desc" },
      },
      accountActivities: {
        orderBy: { createdAt: "desc" },
        take: 40,
      },
    },
  });

  if (!creator) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Creator not found" } });
    return;
  }

  res.json({ success: true, data: creator });
}

export async function updateCreatorStatus(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { status, isVerified } = req.body;

  const user = await prisma.user.findUnique({
    where: { id },
    include: { creatorProfile: true },
  });

  if (!user) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Creator not found" } });
    return;
  }

  const previousValue = { status: user.status, isVerified: user.creatorProfile?.isVerified };

  if (status) {
    await prisma.user.update({
      where: { id },
      data: { status },
    });

    await logAccountActivity({
      userId: id,
      creatorCode: user.creatorProfile?.creatorCode,
      action: status === "SUSPENDED" ? "ACCOUNT_SUSPENDED" : "ACCOUNT_REACTIVATED",
      details: { previousStatus: user.status, newStatus: status },
      req,
    });
  }

  if (isVerified !== undefined && user.creatorProfile) {
    await prisma.creatorProfile.update({
      where: { userId: id },
      data: { isVerified: Boolean(isVerified) },
    });
  }

  if (req.user) {
    await logAdminActivity({
      adminId: req.user.userId,
      action: "CREATOR_STATUS_UPDATE",
      targetResource: "USER",
      targetId: id,
      previousValue,
      newValue: { status, isVerified },
      req,
    });
  }

  res.json({ success: true, message: "Creator status updated" });
}

// Public performance leaderboard derived directly from database records
export async function getPublicLeaderboard(req: Request, res: Response): Promise<void> {
  const creators = await prisma.user.findMany({
    where: { role: "CREATOR", status: "ACTIVE" },
    orderBy: {
      creatorProfile: {
        totalEarnings: "desc",
      },
    },
    take: 20,
    select: {
      id: true,
      email: true,
      creatorProfile: {
        select: {
          displayName: true,
          handle: true,
          avatarUrl: true,
          totalEarnings: true,
          totalViews: true,
          isVerified: true,
        },
      },
      _count: {
        select: {
          submissions: {
            where: { status: "VERIFIED" },
          },
        },
      },
    },
  });

  const formatted = creators.map((c, idx) => ({
    id: c.id,
    rank: idx + 1,
    creatorName: c.creatorProfile?.displayName || c.email.split("@")[0],
    handle: `@${c.creatorProfile?.handle || c.email.split("@")[0]}`,
    avatarUrl:
      c.creatorProfile?.avatarUrl ||
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80",
    verifiedViews: c.creatorProfile?.totalViews || 0,
    approvedPosts: c._count.submissions || 0,
    rewardEarned: c.creatorProfile?.totalEarnings || 0,
    status: "Audited",
  }));

  res.json({ success: true, data: formatted });
}

