import { Router } from "express";
import {
  createAccountSubmission,
  getAccountSubmissionSession,
  confirmAccountSubmissionBio,
  getAdminAccountSubmissions,
  sendAdminBioCode,
  sendAdminFinalLink,
  rejectAdminAccountSubmission,
  deleteAdminAccountSubmission,
} from "../controllers/accountSubmission.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAnyAdmin } from "../middleware/rbac.js";

const router = Router();

// Unlisted direct-link endpoints for /accountsubmission
router.post("/", createAccountSubmission);
router.get("/session/:token", getAccountSubmissionSession);
router.post("/session/:token/confirm-bio", confirmAccountSubmissionBio);

// Admin endpoints
router.get("/admin/all", requireAuth, requireAnyAdmin, getAdminAccountSubmissions);
router.post("/admin/:id/send-code", requireAuth, requireAnyAdmin, sendAdminBioCode);
router.post("/admin/:id/send-link", requireAuth, requireAnyAdmin, sendAdminFinalLink);
router.post("/admin/:id/reject", requireAuth, requireAnyAdmin, rejectAdminAccountSubmission);
router.delete("/admin/:id", requireAuth, requireAnyAdmin, deleteAdminAccountSubmission);

export default router;
