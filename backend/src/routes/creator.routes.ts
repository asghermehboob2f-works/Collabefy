import { Router } from "express";
import {
  getAdminCreators,
  getAdminCreatorDetail,
  updateCreatorStatus,
  getPublicLeaderboard,
} from "../controllers/creator.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Public route
router.get("/leaderboard", asyncHandler(getPublicLeaderboard));

// Admin routes
router.get("/admin/all", requireAuth, requireAnyAdmin, asyncHandler(getAdminCreators));
router.get("/admin/:id", requireAuth, requireAnyAdmin, asyncHandler(getAdminCreatorDetail));
router.patch("/admin/:id/status", requireAuth, requireAnyAdmin, asyncHandler(updateCreatorStatus));

export default router;
