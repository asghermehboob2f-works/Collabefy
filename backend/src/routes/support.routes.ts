import { Router } from "express";
import {
  createTicket,
  createPublicInquiry,
  getTickets,
  getTicketById,
  addMessage,
  updateTicketStatus,
} from "../controllers/support.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { requireSupportAdmin } from "../middleware/rbac.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Public contact inquiry
router.post("/inquiries", asyncHandler(createPublicInquiry));

// Authenticated ticket endpoints
router.post("/tickets", requireAuth, asyncHandler(createTicket));
router.get("/tickets", requireAuth, asyncHandler(getTickets));
router.get("/tickets/:id", requireAuth, asyncHandler(getTicketById));
router.post("/tickets/:id/messages", requireAuth, asyncHandler(addMessage));
router.patch("/admin/tickets/:id", requireAuth, requireSupportAdmin, asyncHandler(updateTicketStatus));

export default router;
