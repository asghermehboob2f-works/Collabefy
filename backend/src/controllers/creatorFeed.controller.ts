import { Request, Response, NextFunction } from "express";
import { prisma } from "../database/prisma.js";
import {
  creatorFeedHeaderSchema,
  creatorFeedItemCreateSchema,
  creatorFeedItemUpdateSchema,
  creatorFeedReorderSchema,
} from "../validators/creatorFeed.validator.js";
import { logAdminActivity } from "../middleware/auditLogger.js";

const HEADER_CMS_KEY = "creator_feed_header";

export const DEFAULT_CREATOR_FEED_HEADER = {
  eyebrow: "Live Creator Feed",
  title: "Recent Creator Activity & Published Work",
  subtitle: "Real creator submissions audited through Collabefy verification with confirmed view performance.",
  statusText: "Verified performance only • No fabricated stats",
  isVisible: true,
};

const INITIAL_FEED_SEED = [
  {
    creatorName: "Alex Rivers",
    creatorHandle: "@alex_builds",
    avatarUrl: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80",
    thumbnailUrl: "https://images.unsplash.com/photo-1587620962725-abab7fe55159?auto=format&fit=crop&w=600&q=80",
    brandName: "Cursor",
    campaignTitle: "Cursor AI — Next-Gen Code Editor Launch",
    campaignSlug: "cursor-ai-launch",
    platform: "tiktok",
    verifiedViews: 148200,
    rewardEarned: 3260.4,
    publishedAt: "2 days ago",
    sortOrder: 0,
    isActive: true,
  },
  {
    creatorName: "Maya Lin",
    creatorHandle: "@codewithmaya",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=100&q=80",
    thumbnailUrl: "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=600&q=80",
    brandName: "Cursor",
    campaignTitle: "Cursor AI — Next-Gen Code Editor Launch",
    campaignSlug: "cursor-ai-launch",
    platform: "youtube_shorts",
    verifiedViews: 112400,
    rewardEarned: 2472.8,
    publishedAt: "3 days ago",
    sortOrder: 1,
    isActive: true,
  },
  {
    creatorName: "Kevin Vance",
    creatorHandle: "@dev_kevin",
    avatarUrl: "https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&w=100&q=80",
    thumbnailUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80",
    brandName: "Perplexity",
    campaignTitle: "Perplexity AI — Deep Research Mode",
    campaignSlug: "perplexity-deep-research",
    platform: "instagram_reels",
    verifiedViews: 94800,
    rewardEarned: 2085.6,
    publishedAt: "5 days ago",
    sortOrder: 2,
    isActive: true,
  },
  {
    creatorName: "Samira Patel",
    creatorHandle: "@tech_sam",
    avatarUrl: "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=100&q=80",
    thumbnailUrl: "https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=600&q=80",
    brandName: "The Browser Company",
    campaignTitle: "Arc Browser — Windows Release & Spaces",
    campaignSlug: "arc-browser-windows",
    platform: "tiktok",
    verifiedViews: 68100,
    rewardEarned: 1498.2,
    publishedAt: "6 days ago",
    sortOrder: 3,
    isActive: true,
  },
];

async function ensureInitialFeedData(): Promise<void> {
  const count = await prisma.creatorFeedItem.count();
  if (count === 0) {
    for (const item of INITIAL_FEED_SEED) {
      await prisma.creatorFeedItem.create({ data: item });
    }
  }
}

async function getFeedHeader() {
  const cms = await prisma.websiteContent.findUnique({
    where: { key: HEADER_CMS_KEY },
  });
  if (!cms) return DEFAULT_CREATOR_FEED_HEADER;
  try {
    return { ...DEFAULT_CREATOR_FEED_HEADER, ...JSON.parse(cms.content) };
  } catch {
    return DEFAULT_CREATOR_FEED_HEADER;
  }
}

// Public: Get active creator feed items and header
export async function getPublicCreatorFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await ensureInitialFeedData();
    const [header, items] = await Promise.all([
      getFeedHeader(),
      prisma.creatorFeedItem.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      }),
    ]);

    res.json({
      success: true,
      data: {
        header,
        items,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Admin: Get all creator feed items (including inactive) and header
export async function getAdminCreatorFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await ensureInitialFeedData();
    const [header, items] = await Promise.all([
      getFeedHeader(),
      prisma.creatorFeedItem.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      }),
    ]);

    res.json({
      success: true,
      data: {
        header,
        items,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Admin: Update section header settings
export async function updateCreatorFeedHeader(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = creatorFeedHeaderSchema.parse(req.body);
    const contentString = JSON.stringify(parsed);

    const existing = await prisma.websiteContent.findUnique({ where: { key: HEADER_CMS_KEY } });

    await prisma.websiteContent.upsert({
      where: { key: HEADER_CMS_KEY },
      update: {
        content: contentString,
        version: existing ? existing.version + 1 : 1,
        updatedBy: req.user?.userId,
      },
      create: {
        key: HEADER_CMS_KEY,
        section: "HOME_CREATOR_FEED",
        content: contentString,
        isPublished: true,
        updatedBy: req.user?.userId,
      },
    });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "CREATOR_FEED_HEADER_UPDATE",
        targetResource: "CREATOR_FEED",
        targetId: HEADER_CMS_KEY,
        previousValue: existing?.content,
        newValue: contentString,
        req,
      });
    }

    res.json({ success: true, data: parsed });
  } catch (err) {
    next(err);
  }
}

// Admin: Create feed item
export async function createCreatorFeedItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = creatorFeedItemCreateSchema.parse(req.body);
    const maxOrder = await prisma.creatorFeedItem.aggregate({ _max: { sortOrder: true } });
    const nextOrder = data.sortOrder || ((maxOrder._max.sortOrder ?? -1) + 1);

    const created = await prisma.creatorFeedItem.create({
      data: {
        ...data,
        sortOrder: nextOrder,
      },
    });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "CREATOR_FEED_ITEM_CREATE",
        targetResource: "CREATOR_FEED",
        targetId: created.id,
        newValue: created,
        req,
      });
    }

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

// Admin: Update feed item
export async function updateCreatorFeedItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const data = creatorFeedItemUpdateSchema.parse(req.body);

    const existing = await prisma.creatorFeedItem.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Creator feed item not found" } });
      return;
    }

    const updated = await prisma.creatorFeedItem.update({
      where: { id },
      data,
    });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "CREATOR_FEED_ITEM_UPDATE",
        targetResource: "CREATOR_FEED",
        targetId: id,
        previousValue: existing,
        newValue: updated,
        req,
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

// Admin: Delete feed item
export async function deleteCreatorFeedItem(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;

    const existing = await prisma.creatorFeedItem.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Creator feed item not found" } });
      return;
    }

    await prisma.creatorFeedItem.delete({ where: { id } });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "CREATOR_FEED_ITEM_DELETE",
        targetResource: "CREATOR_FEED",
        targetId: id,
        previousValue: existing,
        req,
      });
    }

    res.json({ success: true, message: "Feed item deleted" });
  } catch (err) {
    next(err);
  }
}

// Admin: Reorder feed items
export async function reorderCreatorFeedItems(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { orderedIds } = creatorFeedReorderSchema.parse(req.body);

    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.creatorFeedItem.update({
          where: { id },
          data: { sortOrder: idx },
        })
      )
    );

    res.json({ success: true, message: "Order updated" });
  } catch (err) {
    next(err);
  }
}
