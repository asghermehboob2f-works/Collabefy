import { Router } from "express";
import {
  createSubmission,
  getMySubmissions,
  getAdminSubmissions,
  reviewSubmission,
} from "../controllers/submission.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireCampaignAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Creator submission
router.post("/", requireAuth, asyncHandler(createSubmission));
router.get("/my", requireAuth, asyncHandler(getMySubmissions));

// Admin review
router.get("/admin/all", requireAuth, requireCampaignAdmin, asyncHandler(getAdminSubmissions));
router.patch("/admin/:id/review", requireAuth, requireCampaignAdmin, asyncHandler(reviewSubmission));

export default router;
