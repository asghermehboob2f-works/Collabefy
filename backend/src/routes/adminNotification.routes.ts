import { Router } from "express";
import {
  getVapidPublicKey,
  getAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  getAdminPushSubscriptions,
  registerAdminPushSubscription,
  removeAdminPushSubscription,
  getAdminNotificationPreferences,
  updateAdminNotificationPreferences,
  sendAdminTestNotification,
} from "../controllers/adminNotification.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Public: VAPID public key for Web Push (no auth needed - frontend checks this)
router.get("/vapid-public-key", asyncHandler(getVapidPublicKey));

// Admin-Only: All other endpoints require valid auth + admin role
router.use(requireAuth, requireAnyAdmin);

router.get("/", asyncHandler(getAdminNotifications));
router.post("/read-all", asyncHandler(markAllAdminNotificationsRead));
router.patch("/:id/read", asyncHandler(markAdminNotificationRead));

router.get("/subscriptions", asyncHandler(getAdminPushSubscriptions));
router.post("/subscriptions", asyncHandler(registerAdminPushSubscription));
router.delete("/subscriptions/:id", asyncHandler(removeAdminPushSubscription));

router.get("/preferences", asyncHandler(getAdminNotificationPreferences));
router.put("/preferences", asyncHandler(updateAdminNotificationPreferences));

router.post("/test", asyncHandler(sendAdminTestNotification));

export default router;
