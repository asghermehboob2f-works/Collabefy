import { Router } from "express";
import {
  getPublicCreatorFeed,
  getAdminCreatorFeed,
  updateCreatorFeedHeader,
  createCreatorFeedItem,
  updateCreatorFeedItem,
  deleteCreatorFeedItem,
  reorderCreatorFeedItems,
} from "../controllers/creatorFeed.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin } from "../middleware/rbac.js";

const router = Router();

// Public endpoint
router.get("/", getPublicCreatorFeed);

// Admin endpoints
router.get("/admin/all", requireAuth, requireAnyAdmin, getAdminCreatorFeed);
router.put("/admin/header", requireAuth, requireAnyAdmin, updateCreatorFeedHeader);
router.post("/admin/items", requireAuth, requireAnyAdmin, createCreatorFeedItem);
router.patch("/admin/items/:id", requireAuth, requireAnyAdmin, updateCreatorFeedItem);
router.delete("/admin/items/:id", requireAuth, requireAnyAdmin, deleteCreatorFeedItem);
router.put("/admin/reorder", requireAuth, requireAnyAdmin, reorderCreatorFeedItems);

export default router;
