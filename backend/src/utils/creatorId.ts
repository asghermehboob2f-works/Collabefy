import { Request } from "express";
import { prisma } from "../database/prisma.js";

/**
 * Generates a collision-safe, sequential public Creator ID (e.g., CLB-100001).
 */
export async function generateNextCreatorCode(tx: any = prisma): Promise<string> {
  const existing = await tx.creatorProfile.findMany({
    where: {
      creatorCode: {
        startsWith: "CLB-",
      },
    },
    select: { creatorCode: true },
  });

  let maxNum = 100000;
  for (const row of existing) {
    if (!row.creatorCode) continue;
    const match = /^CLB-(\d+)$/.exec(row.creatorCode);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }

  let candidate = maxNum + 1;
  for (let i = 0; i < 25; i++) {
    const code = `CLB-${candidate}`;
    const conflict = await tx.creatorProfile.findUnique({
      where: { creatorCode: code },
      select: { id: true },
    });
    if (!conflict) {
      return code;
    }
    candidate++;
  }

  return `CLB-${Date.now().toString().slice(-6)}`;
}

/**
 * Ensures a creator user has a CreatorProfile and a permanent CLB-XXXXXX Creator ID.
 */
export async function ensureCreatorProfileAndCode(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { creatorProfile: true },
  });
  if (!user) return null;

  if (user.creatorProfile?.creatorCode) {
    return user.creatorProfile.creatorCode;
  }

  return await prisma.$transaction(async (tx) => {
    const code = await generateNextCreatorCode(tx);
    if (user.creatorProfile) {
      await tx.creatorProfile.update({
        where: { id: user.creatorProfile.id },
        data: {
          creatorCode: code,
          fullName: user.creatorProfile.fullName || user.creatorProfile.displayName,
        },
      });
    } else {
      const baseHandle = (user.username || user.email.split("@")[0])
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "");
      const uniqueHandle = `${baseHandle}_${user.id.slice(-4)}`;
      await tx.creatorProfile.create({
        data: {
          userId: user.id,
          creatorCode: code,
          fullName: user.username || user.email.split("@")[0],
          displayName: user.username || user.email.split("@")[0],
          handle: uniqueHandle,
        },
      });
    }
    return code;
  });
}

/**
 * Idempotently backfills permanent Creator IDs for all existing CREATOR accounts
 * and CampaignApplication records on startup.
 */
export async function backfillExistingCreators(): Promise<void> {
  const creators = await prisma.user.findMany({
    where: { role: "CREATOR" },
    include: { creatorProfile: true },
    orderBy: { createdAt: "asc" },
  });

  for (const c of creators) {
    if (!c.creatorProfile || !c.creatorProfile.creatorCode) {
      await ensureCreatorProfileAndCode(c.id);
    }
  }

  // Backfill creatorCode on existing CampaignApplication rows if missing
  const appsMissingCode = await prisma.campaignApplication.findMany({
    where: { creatorCode: null },
    include: { creator: { include: { creatorProfile: true } } },
  });

  for (const app of appsMissingCode) {
    const code =
      app.creator?.creatorProfile?.creatorCode ||
      (await ensureCreatorProfileAndCode(app.creatorId));
    if (code) {
      await prisma.campaignApplication.update({
        where: { id: app.id },
        data: {
          creatorCode: code,
          creatorName:
            app.creatorName ||
            app.creator?.creatorProfile?.displayName ||
            app.creator?.email?.split("@")[0] ||
            "Creator",
        },
      });
    }
  }
}

export async function logAccountActivity(params: {
  userId: string;
  creatorCode?: string | null;
  action: string;
  campaignId?: string | null;
  participationId?: string | null;
  details?: Record<string, any> | null;
  req?: Request;
}): Promise<void> {
  try {
    const ipAddress = params.req
      ? ((params.req.headers["x-forwarded-for"] as string) || params.req.socket?.remoteAddress || null)
      : null;
    const userAgent = params.req ? (params.req.headers["user-agent"] || null) : null;

    await prisma.accountActivity.create({
      data: {
        userId: params.userId,
        creatorCode: params.creatorCode || null,
        action: params.action,
        campaignId: params.campaignId || null,
        participationId: params.participationId || null,
        details: params.details ? JSON.stringify(params.details) : null,
        ipAddress,
        userAgent,
      },
    });
  } catch (err: any) {
    console.warn("[ACCOUNT_ACTIVITY_WARN]", err?.message);
  }
}
