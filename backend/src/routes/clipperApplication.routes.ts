import { Router } from "express";
import {
  submitClipperApplication,
  getClipperApplicationForCampaign,
  joinApprovedCampaignMembership,
  getMyClipperApplications,
  getMyClipperApplicationById,
  updateMyClipperApplication,
  withdrawMyClipperApplication,
  getMyClipperDashboard,
  getAdminClipperApplications,
  getAdminClipperApplicationById,
  updateAdminClipperApplicationStatus,
  approveAdminClipperApplication,
  rejectAdminClipperApplication,
  requestInfoAdminClipperApplication,
  assignModeratorAdminClipperApplication,
  addNotesAdminClipperApplication,
  verifyAccountAdminClipperApplication,
  getAdminCampaignAccounts,
  createAdminCampaignAccount,
  updateAdminCampaignAccount,
  rotateCampaignAccountCredential,
  revealCampaignAccountCredential,
  deleteCampaignAccountCredential,
} from "../controllers/clipperApplication.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireCampaignAdmin, requireRole } from "../middleware/rbac.js";

const router = Router();
const requireVaultAdmin = requireRole("SUPER_ADMIN", "ADMIN");

// Clipper Campaign Onboarding & Membership
router.post("/campaigns/:campaignId/clipper-applications", requireAuth, submitClipperApplication);
router.get("/campaigns/:campaignId/clipper-application", requireAuth, getClipperApplicationForCampaign);
router.post("/campaigns/:campaignId/join-membership", requireAuth, joinApprovedCampaignMembership);

// Clipper Applications & Dashboard
router.get("/clipper/applications", requireAuth, getMyClipperApplications);
router.get("/clipper/applications/:applicationId", requireAuth, getMyClipperApplicationById);
router.patch("/clipper/applications/:applicationId", requireAuth, updateMyClipperApplication);
router.post("/clipper/applications/:applicationId/withdraw", requireAuth, withdrawMyClipperApplication);
router.get("/clipper/dashboard", requireAuth, getMyClipperDashboard);

// Admin Clipper Applications
router.get("/admin/clipper-applications", requireAuth, requireCampaignAdmin, getAdminClipperApplications);
router.get("/admin/clipper-applications/:applicationId", requireAuth, requireCampaignAdmin, getAdminClipperApplicationById);
router.patch("/admin/clipper-applications/:applicationId/status", requireAuth, requireCampaignAdmin, updateAdminClipperApplicationStatus);
router.post("/admin/clipper-applications/:applicationId/approve", requireAuth, requireCampaignAdmin, approveAdminClipperApplication);
router.post("/admin/clipper-applications/:applicationId/reject", requireAuth, requireCampaignAdmin, rejectAdminClipperApplication);
router.post("/admin/clipper-applications/:applicationId/request-information", requireAuth, requireCampaignAdmin, requestInfoAdminClipperApplication);
router.post("/admin/clipper-applications/:applicationId/assign-moderator", requireAuth, requireCampaignAdmin, assignModeratorAdminClipperApplication);
router.post("/admin/clipper-applications/:applicationId/notes", requireAuth, requireCampaignAdmin, addNotesAdminClipperApplication);
router.post("/admin/clipper-applications/:applicationId/verify-account", requireAuth, requireCampaignAdmin, verifyAccountAdminClipperApplication);

// Admin Campaign Instagram Accounts & Credential Vault (strictly guarded)
router.get("/admin/campaign-accounts", requireAuth, requireCampaignAdmin, getAdminCampaignAccounts);
router.post("/admin/campaign-accounts", requireAuth, requireVaultAdmin, createAdminCampaignAccount);
router.patch("/admin/campaign-accounts/:accountId", requireAuth, requireVaultAdmin, updateAdminCampaignAccount);
router.post("/admin/campaign-accounts/:accountId/credentials/rotate", requireAuth, requireVaultAdmin, rotateCampaignAccountCredential);
router.post("/admin/campaign-accounts/:accountId/credentials/reveal", requireAuth, requireVaultAdmin, revealCampaignAccountCredential);
router.delete("/admin/campaign-accounts/:accountId/credentials", requireAuth, requireVaultAdmin, deleteCampaignAccountCredential);

export default router;
