import { Router } from "express";
import {
  register,
  login,
  adminLogin,
  adminLogout,
  refresh,
  logout,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
  getMyActivity,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.post("/register", authRateLimiter, register);
router.post("/login", authRateLimiter, login);
router.post("/admin/login", authRateLimiter, adminLogin);
router.post("/admin/logout", adminLogout);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", authRateLimiter, forgotPassword);
router.post("/reset-password", authRateLimiter, resetPassword);
router.get("/me", requireAuth, getMe);
router.get("/activity", requireAuth, getMyActivity);
router.patch("/profile", requireAuth, updateProfile);

export default router;
