import webPush from "web-push";
import { prisma } from "../database/prisma.js";

export type AdminEventType =
  | "CAMPAIGN_APPLICATION"
  | "CONTENT_SUBMISSION"
  | "USER_REGISTRATION"
  | "DISCORD_SUBMISSION"
  | "ACCOUNT_SUBMISSION"
  | "WITHDRAWAL_REQUEST"
  | "TEST_NOTIFICATION";

const ADMIN_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "CAMPAIGN_MANAGER",
  "FINANCE_MANAGER",
  "SUPPORT_MANAGER",
];

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@collabefy.com";

  if (!publicKey || !privateKey) {
    return false;
  }

  if (!vapidConfigured) {
    try {
      webPush.setVapidDetails(subject, publicKey, privateKey);
      vapidConfigured = true;
    } catch (err) {
      console.error("[AdminNotification] Failed to configure VAPID details:", err);
      return false;
    }
  }
  return true;
}

export function getVapidPublicKeyStatus(): { configured: boolean; publicKey: string | null } {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || null;
  return {
    configured: Boolean(publicKey && privateKey),
    publicKey: publicKey && privateKey ? publicKey : null,
  };
}

export function sanitizeAdminDestination(url?: string | null): string {
  if (!url || typeof url !== "string") return "/admin";
  const trimmed = url.trim();
  if (trimmed.startsWith("/admin") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/admin";
}

function isEventEnabledForPreference(
  pref: {
    campaignApplications: boolean;
    contentSubmissions: boolean;
    userRegistrations: boolean;
    discordSubmissions: boolean;
    accountSubmissions: boolean;
    withdrawalRequests: boolean;
  } | null,
  eventType: AdminEventType
): boolean {
  if (!pref) return true;
  switch (eventType) {
    case "CAMPAIGN_APPLICATION":
      return pref.campaignApplications;
    case "CONTENT_SUBMISSION":
      return pref.contentSubmissions;
    case "USER_REGISTRATION":
      return pref.userRegistrations;
    case "DISCORD_SUBMISSION":
      return pref.discordSubmissions;
    case "ACCOUNT_SUBMISSION":
      return pref.accountSubmissions;
    case "WITHDRAWAL_REQUEST":
      return pref.withdrawalRequests;
    case "TEST_NOTIFICATION":
      return true;
    default:
      return true;
  }
}

export async function deliverPushToAdmin(
  adminId: string,
  notification: {
    id: string;
    title: string;
    message: string;
    destinationUrl: string;
    eventType: string;
    priority: string;
    idempotencyKey?: string | null;
  }
): Promise<{ sent: number; failed: number; expired: number }> {
  const result = { sent: 0, failed: 0, expired: 0 };
  if (!ensureVapidConfigured()) {
    return result;
  }

  const subscriptions = await prisma.adminPushSubscription.findMany({
    where: { adminId, isActive: true },
  });

  if (subscriptions.length === 0) {
    return result;
  }

  const payload = JSON.stringify({
    notificationId: notification.id,
    title: notification.title,
    body: notification.message,
    url: sanitizeAdminDestination(notification.destinationUrl),
    eventType: notification.eventType,
    priority: notification.priority,
    tag: notification.idempotencyKey || `${notification.eventType}-${notification.id}`,
    timestamp: Date.now(),
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        const res = await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          {
            TTL: 60 * 60 * 12,
            urgency: notification.priority === "HIGH" ? "high" : "normal",
          }
        );
        result.sent++;
        await prisma.adminPushSubscription.update({
          where: { id: sub.id },
          data: { lastUsedAt: new Date() },
        });
        await prisma.adminNotificationLog.create({
          data: {
            notificationId: notification.id,
            subscriptionId: sub.id,
            status: "SENT",
            statusCode: res.statusCode,
          },
        });
      } catch (err: any) {
        const statusCode = Number(err?.statusCode) || null;
        const isExpired = statusCode === 404 || statusCode === 410;
        if (isExpired) {
          result.expired++;
          await prisma.adminPushSubscription
            .update({
              where: { id: sub.id },
              data: { isActive: false },
            })
            .catch(() => {});
        } else {
          result.failed++;
        }
        await prisma.adminNotificationLog
          .create({
            data: {
              notificationId: notification.id,
              subscriptionId: sub.id,
              status: isExpired ? "EXPIRED" : "FAILED",
              statusCode,
              errorMessage: String(err?.message || "Push delivery failed").slice(0, 500),
            },
          })
          .catch(() => {});
      }
    })
  );

  return result;
}

export async function notifyAllAdmins(params: {
  eventType: AdminEventType;
  priority?: "HIGH" | "NORMAL";
  title: string;
  message: string;
  destinationUrl: string;
  relatedId?: string;
  idempotencyKey?: string;
}): Promise<void> {
  try {
    const safeUrl = sanitizeAdminDestination(params.destinationUrl);
    const admins = await prisma.user.findMany({
      where: {
        role: { in: ADMIN_ROLES },
        status: "ACTIVE",
      },
      include: { adminNotificationPreference: true },
    });

    for (const admin of admins) {
      if (!isEventEnabledForPreference(admin.adminNotificationPreference, params.eventType)) {
        continue;
      }

      const perAdminKey = params.idempotencyKey
        ? `${params.idempotencyKey}:${admin.id}`
        : undefined;

      if (perAdminKey) {
        const existing = await prisma.adminNotification.findUnique({
          where: { idempotencyKey: perAdminKey },
        });
        if (existing) {
          continue;
        }
      }

      const notification = await prisma.adminNotification.create({
        data: {
          adminId: admin.id,
          eventType: params.eventType,
          priority: params.priority || "NORMAL",
          title: params.title,
          message: params.message,
          destinationUrl: safeUrl,
          relatedId: params.relatedId || null,
          idempotencyKey: perAdminKey || null,
        },
      });

      // Deliver push asynchronously without blocking caller
      deliverPushToAdmin(admin.id, notification).catch((err) => {
        console.error("[AdminNotification] Push delivery error:", err);
      });
    }
  } catch (err) {
    // Never let notification failures break user-facing operations
    console.error("[AdminNotification] Failed to generate admin notification:", err);
  }
}
