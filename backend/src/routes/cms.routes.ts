import { Router } from "express";
import { getPublicCms, getAdminCms, updateAdminCms } from "../controllers/cms.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Admin
router.get("/admin/all", requireAuth, requireAnyAdmin, asyncHandler(getAdminCms));
router.put("/admin/:key", requireAuth, requireAnyAdmin, asyncHandler(updateAdminCms));

// Public
router.get("/:key", asyncHandler(getPublicCms));

export default router;
