import { Router } from "express";
import {
  joinCampaign,
  getMyParticipations,
  checkCampaignParticipation,
  updateMyParticipationLinks,
  withdrawParticipation,
  getAdminParticipations,
  getAdminParticipationById,
  updateAdminParticipationStatus,
} from "../controllers/participation.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireCampaignAdmin } from "../middleware/rbac.js";

const router = Router();

// Admin endpoints
router.get("/admin/all", requireAuth, requireCampaignAdmin, getAdminParticipations);
router.get("/admin/:id", requireAuth, requireCampaignAdmin, getAdminParticipationById);
router.patch("/admin/:id/status", requireAuth, requireCampaignAdmin, updateAdminParticipationStatus);

// Creator endpoints
router.post("/join", requireAuth, joinCampaign);
router.get("/my", requireAuth, getMyParticipations);
router.get("/check/:campaignId", requireAuth, checkCampaignParticipation);
router.patch("/:id/links", requireAuth, updateMyParticipationLinks);
router.post("/:id/withdraw", requireAuth, withdrawParticipation);

export default router;
