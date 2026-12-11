import { Router } from "express";
import {
  getAdminOverview,
  getPlatformSettings,
  updatePlatformSettings,
  getAdminAuditLogs,
} from "../controllers/admin.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin, requireSuperAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/analytics/overview", requireAuth, requireAnyAdmin, asyncHandler(getAdminOverview));
router.get("/settings", requireAuth, requireAnyAdmin, asyncHandler(getPlatformSettings));
router.put("/settings", requireAuth, requireSuperAdmin, asyncHandler(updatePlatformSettings));
router.get("/audit-logs", requireAuth, requireAnyAdmin, asyncHandler(getAdminAuditLogs));

export default router;
