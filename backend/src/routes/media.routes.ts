import { Router } from "express";
import {
  uploadCampaignMedia,
  getOrphanedMediaReport,
  triggerOrphanedMediaCleanup,
} from "../controllers/media.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireCampaignAdmin } from "../middleware/rbac.js";

const router = Router();

router.post("/upload", requireAuth, requireCampaignAdmin, uploadCampaignMedia);
router.get("/orphans", requireAuth, requireCampaignAdmin, getOrphanedMediaReport);
router.post("/cleanup", requireAuth, requireCampaignAdmin, triggerOrphanedMediaCleanup);

export default router;
