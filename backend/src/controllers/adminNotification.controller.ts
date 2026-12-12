import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../database/prisma.js";
import {
  deliverPushToAdmin,
  getVapidPublicKeyStatus,
} from "../services/adminNotification.service.js";

const subscribeSchema = z.object({
  endpoint: z.string().url("Valid push endpoint URL is required"),
  keys: z.object({
    p256dh: z.string().min(10, "Missing p256dh key"),
    auth: z.string().min(6, "Missing auth key"),
  }),
  deviceLabel: z.string().trim().max(100).optional(),
});

const preferencesSchema = z.object({
  campaignApplications: z.boolean().optional(),
  contentSubmissions: z.boolean().optional(),
  userRegistrations: z.boolean().optional(),
  discordSubmissions: z.boolean().optional(),
  accountSubmissions: z.boolean().optional(),
  withdrawalRequests: z.boolean().optional(),
});

function detectDeviceLabel(userAgent?: string, explicitLabel?: string): string {
  if (explicitLabel && explicitLabel.trim()) return explicitLabel.trim();
  const ua = (userAgent || "").toLowerCase();
  if (ua.includes("android")) {
    return ua.includes("chrome") ? "Android Chrome" : "Android Browser";
  }
  if (ua.includes("iphone") || ua.includes("ipad")) return "iOS Safari / Web";
  if (ua.includes("edg/")) return "Desktop Edge";
  if (ua.includes("firefox")) return "Desktop Firefox";
  if (ua.includes("chrome")) return "Desktop Chrome";
  return "Browser Device";
}

export async function getVapidPublicKey(req: Request, res: Response): Promise<void> {
  const status = getVapidPublicKeyStatus();
  res.json({ success: true, data: status });
}

export async function getAdminNotifications(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }
  const page = Math.max(1, parseInt((req.query.page as string) || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "20", 10) || 20));
  const unreadOnly = req.query.unreadOnly === "true";

  const where: any = { adminId: req.user.userId };
  if (unreadOnly) where.isRead = false;

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.adminNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.adminNotification.count({ where }),
    prisma.adminNotification.count({ where: { adminId: req.user.userId, isRead: false } }),
  ]);

  res.json({
    success: true,
    data: {
      notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
}

export async function markAdminNotificationRead(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }
  const { id } = req.params;
  const existing = await prisma.adminNotification.findUnique({ where: { id } });
  if (!existing || existing.adminId !== req.user.userId) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Notification not found" } });
    return;
  }

  const updated = await prisma.adminNotification.update({
    where: { id },
    data: { isRead: true, readAt: existing.readAt || new Date() },
  });

  res.json({ success: true, data: updated });
}

export async function markAllAdminNotificationsRead(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  await prisma.adminNotification.updateMany({
    where: { adminId: req.user.userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  res.json({ success: true, message: "All notifications marked as read" });
}

export async function getAdminPushSubscriptions(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const subscriptions = await prisma.adminPushSubscription.findMany({
    where: { adminId: req.user.userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      deviceLabel: true,
      userAgent: true,
      isActive: true,
      lastUsedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  res.json({ success: true, data: subscriptions });
}

export async function registerAdminPushSubscription(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const body = subscribeSchema.parse(req.body);
  const userAgent = req.headers["user-agent"] || null;
  const deviceLabel = detectDeviceLabel(userAgent || undefined, body.deviceLabel);

  const sub = await prisma.adminPushSubscription.upsert({
    where: { endpoint: body.endpoint },
    create: {
      adminId: req.user.userId,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      deviceLabel,
      userAgent,
      isActive: true,
      lastUsedAt: new Date(),
    },
    update: {
      adminId: req.user.userId,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      deviceLabel,
      userAgent,
      isActive: true,
      lastUsedAt: new Date(),
    },
    select: {
      id: true,
      deviceLabel: true,
      isActive: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  res.status(201).json({ success: true, data: sub });
}

export async function removeAdminPushSubscription(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const { id } = req.params;
  const existing = await prisma.adminPushSubscription.findUnique({ where: { id } });
  if (!existing || existing.adminId !== req.user.userId) {
    res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Device subscription not found" } });
    return;
  }

  await prisma.adminPushSubscription.delete({ where: { id } });
  res.json({ success: true, message: "Device removed" });
}

export async function getAdminNotificationPreferences(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const pref = await prisma.adminNotificationPreference.upsert({
    where: { adminId: req.user.userId },
    create: { adminId: req.user.userId },
    update: {},
  });

  res.json({ success: true, data: pref });
}

export async function updateAdminNotificationPreferences(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const body = preferencesSchema.parse(req.body);
  const pref = await prisma.adminNotificationPreference.upsert({
    where: { adminId: req.user.userId },
    create: {
      adminId: req.user.userId,
      ...body,
    },
    update: body,
  });

  res.json({ success: true, data: pref });
}

export async function sendAdminTestNotification(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    return;
  }

  const notification = await prisma.adminNotification.create({
    data: {
      adminId: req.user.userId,
      eventType: "TEST_NOTIFICATION",
      priority: "HIGH",
      title: "Collabefy Admin Alerts Active",
      message: "Test push notification delivered! You will be alerted on new applications and submissions.",
      destinationUrl: "/admin/notifications",
    },
  });

  const delivery = await deliverPushToAdmin(req.user.userId, notification);

  res.json({
    success: true,
    data: {
      notification,
      delivery,
    },
  });
}
