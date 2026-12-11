import { Router } from "express";
import {
  getCreatorBalance,
  requestWithdrawal,
  getAdminFinanceOverview,
  getAdminWithdrawals,
  reviewWithdrawal,
  getAdminLedger,
} from "../controllers/finance.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireFinanceAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Creator routes
router.get("/balance", requireAuth, asyncHandler(getCreatorBalance));
router.post("/withdraw", requireAuth, asyncHandler(requestWithdrawal));

// Admin routes
router.get("/admin/overview", requireAuth, requireFinanceAdmin, asyncHandler(getAdminFinanceOverview));
router.get("/admin/withdrawals", requireAuth, requireFinanceAdmin, asyncHandler(getAdminWithdrawals));
router.patch("/admin/withdrawals/:id/review", requireAuth, requireFinanceAdmin, asyncHandler(reviewWithdrawal));
router.get("/admin/ledger", requireAuth, requireFinanceAdmin, asyncHandler(getAdminLedger));

export default router;
