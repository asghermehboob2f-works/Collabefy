import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { prisma } from "../database/prisma.js";
import { config } from "../config/env.js";
import { hashPassword, comparePassword } from "../utils/password.js";
import {
  generateAccessToken,
  generateAdminAccessToken,
  generateRefreshToken,
  generateAdminRefreshToken,
  setAuthCookies,
  setAdminAuthCookies,
  clearAuthCookies,
  clearAdminAuthCookies,
  verifyRefreshToken,
} from "../utils/jwt.js";
import { registerSchema, loginSchema, updateProfileSchema, forgotPasswordSchema, resetPasswordSchema } from "../validators/auth.validator.js";
import { logAdminActivity } from "../middleware/auditLogger.js";
import { notifyAllAdmins } from "../services/adminNotification.service.js";
import {
  generateNextCreatorCode,
  ensureCreatorProfileAndCode,
  logAccountActivity,
} from "../utils/creatorId.js";
import { sendMail, isMailConfigured } from "../services/mail.service.js";
import {
  buildPasswordResetEmail,
  buildPasswordChangedEmail,
} from "../services/emailTemplates.js";

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = registerSchema.parse(req.body);

  if (data.passwordConfirmation && data.password !== data.passwordConfirmation) {
    res.status(400).json({
      success: false,
      error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match" },
    });
    return;
  }

  const cleanEmail = data.email.toLowerCase().trim();
  const existingEmail = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (existingEmail) {
    res.status(400).json({
      success: false,
      error: { code: "EMAIL_EXISTS", message: "An account with this email already exists" },
    });
    return;
  }

  const rawUsername = data.username || data.email.split("@")[0];
  const normalizedUsername = rawUsername.toLowerCase().trim().replace(/[^a-z0-9._/-]/g, "");

  const existingUsername = await prisma.user.findUnique({
    where: { username: normalizedUsername },
  });

  if (existingUsername) {
    res.status(400).json({
      success: false,
      error: { code: "USERNAME_EXISTS", message: "This username is already taken. Please choose another." },
    });
    return;
  }

  const passwordHash = await hashPassword(data.password);

  const user = await prisma.$transaction(async (tx) => {
    let creatorCode: string | null = null;
    let uniqueHandle = (data.handle || data.username || normalizedUsername).toLowerCase().replace(/[^a-z0-9._/-]/g, "");
    if (!uniqueHandle || uniqueHandle.length < 2) {
      uniqueHandle = `creator_${Date.now().toString().slice(-5)}`;
    }

    if (data.role === "CREATOR") {
      creatorCode = await generateNextCreatorCode(tx);
      const existingHandle = await tx.creatorProfile.findUnique({
        where: { handle: uniqueHandle },
        select: { id: true },
      });
      if (existingHandle) {
        uniqueHandle = `${uniqueHandle}_${Math.floor(100 + Math.random() * 900)}`;
      }
    }

    const createdUser = await tx.user.create({
      data: {
        email: cleanEmail,
        username: normalizedUsername,
        passwordHash,
        role: data.role,
        status: "ACTIVE",
        lastLoginAt: new Date(),
        creatorProfile:
          data.role === "CREATOR"
            ? {
                create: {
                  creatorCode,
                  fullName: data.fullName || data.displayName || data.username || data.email.split("@")[0],
                  displayName: data.displayName || data.fullName || data.username || data.email.split("@")[0],
                  handle: uniqueHandle,
                },
              }
            : undefined,
        brandProfile:
          data.role === "BRAND"
            ? {
                create: {
                  companyName: data.companyName || "My Brand",
                },
              }
            : undefined,
      },
      include: {
        creatorProfile: true,
        brandProfile: true,
        adminProfile: true,
      },
    });

    return createdUser;
  });

  await logAccountActivity({
    userId: user.id,
    creatorCode: user.creatorProfile?.creatorCode,
    action: "ACCOUNT_REGISTERED",
    details: { email: user.email, role: user.role },
    req,
  });

  const displayHandle = user.creatorProfile?.displayName || user.username || user.email.split("@")[0];
  void notifyAllAdmins({
    eventType: "USER_REGISTRATION",
    priority: "NORMAL",
    title: "New User Registered",
    message: `${displayHandle} has just registered on Collabefy.`,
    destinationUrl: `/admin/website-signups?userId=${user.id}`,
    relatedId: user.id,
    idempotencyKey: `user-reg-${user.id}`,
  });

  const payload = { userId: user.id, email: user.email, role: user.role };
  const accessToken = generateAccessToken(payload);
  const { token: refreshToken, hash: refreshHash } = generateRefreshToken(payload);

  // Store refresh token in DB
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refreshHash,
      expiresAt,
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
    },
  });

  setAuthCookies(res, accessToken, refreshToken);

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        status: user.status,
        creatorProfile: user.creatorProfile,
        brandProfile: user.brandProfile,
        adminProfile: user.adminProfile,
      },
      accessToken,
    },
  });
  } catch (err) {
    next(err);
  }
}

const ADMIN_ROLES_SET = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "CAMPAIGN_MANAGER",
  "FINANCE_MANAGER",
  "SUPPORT_MANAGER",
]);

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const identifier = (parsed.username || parsed.email || "").trim().replace(/^["']|["']$/g, "").toLowerCase();
    const password = parsed.password;

    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { username: identifier },
        ],
      },
      include: {
        creatorProfile: true,
        brandProfile: true,
      },
    });

    // Strictly reject admin accounts from the public user login endpoint
    if (!user || ADMIN_ROLES_SET.has(user.role)) {
      res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
      });
      return;
    }

    if (user.status === "SUSPENDED") {
      res.status(403).json({
        success: false,
        error: { code: "ACCOUNT_SUSPENDED", message: "This account has been suspended" },
      });
      return;
    }

    const isPasswordValid = await comparePassword(password, user.passwordHash);
    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
      });
      return;
    }

    // Ensure legacy creator has a permanent Creator ID
    if (user.role === "CREATOR" && !user.creatorProfile?.creatorCode) {
      await ensureCreatorProfileAndCode(user.id);
      user = (await prisma.user.findUnique({
        where: { id: user.id },
        include: { creatorProfile: true, brandProfile: true },
      }))!;
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logAccountActivity({
      userId: user.id,
      creatorCode: user.creatorProfile?.creatorCode,
      action: "LOGIN_SUCCESS",
      req,
    });

    const payload = { userId: user.id, email: user.email, role: user.role, realm: "user" as const };
    const accessToken = generateAccessToken(payload);
    const { token: refreshToken, hash: refreshHash } = generateRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refreshHash,
        expiresAt,
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
        userAgent: req.headers["user-agent"],
      },
    });

    setAuthCookies(res, accessToken, refreshToken);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          role: user.role,
          status: user.status,
          creatorProfile: user.creatorProfile,
          brandProfile: user.brandProfile,
        },
        accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const identifier = (parsed.username || parsed.email || "").trim().replace(/^["']|["']$/g, "").toLowerCase();
    const password = parsed.password;

    const cleanEnvEmail = config.adminEmail.trim().replace(/^["']|["']$/g, "").toLowerCase();
    const cleanEnvPass = config.adminPassword.trim().replace(/^["']|["']$/g, "");

    const isEnvAdmin =
      (identifier === cleanEnvEmail ||
        identifier === "admin" ||
        identifier === (process.env.ADMIN_ID || "").toLowerCase()) &&
      password === cleanEnvPass;

    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { username: identifier },
        ],
      },
      include: {
        adminProfile: true,
      },
    });

    if (!user && isEnvAdmin) {
      const passwordHash = await hashPassword(password);
      user = await prisma.user.create({
        data: {
          email: config.adminEmail.toLowerCase(),
          passwordHash,
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          isEmailVerified: true,
          adminProfile: {
            create: {
              department: "Executive Management",
              permissions: JSON.stringify(["*"]),
            },
          },
        },
        include: {
          adminProfile: true,
        },
      });
    }

    if (!user) {
      res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid administrator credentials." },
      });
      return;
    }

    // Strictly reject non-admin accounts (CREATOR / BRAND) from the Admin Portal
    if (!ADMIN_ROLES_SET.has(user.role)) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Access denied. Administrative clearance required." },
      });
      return;
    }

    if (user.status === "SUSPENDED") {
      res.status(403).json({
        success: false,
        error: { code: "ACCOUNT_SUSPENDED", message: "This administrator account has been suspended." },
      });
      return;
    }

    let isPasswordValid = isEnvAdmin && (user.role === "SUPER_ADMIN" || user.role === "ADMIN");
    if (!isPasswordValid) {
      isPasswordValid = await comparePassword(password, user.passwordHash);
    }

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid administrator credentials." },
      });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const payload = { userId: user.id, email: user.email, role: user.role, realm: "admin" as const };
    const accessToken = generateAdminAccessToken(payload);
    const { token: refreshToken, hash: refreshHash } = generateAdminRefreshToken(payload);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refreshHash,
        expiresAt,
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
        userAgent: req.headers["user-agent"],
      },
    });

    setAdminAuthCookies(res, accessToken, refreshToken);

    await logAdminActivity({
      adminId: user.id,
      action: "ADMIN_LOGIN",
      targetResource: "AUTH",
      targetId: user.id,
      req,
    });

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          status: user.status,
          adminProfile: user.adminProfile,
        },
        accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminLogout(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.collabefy_admin_refresh;
  if (refreshToken) {
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hash },
      data: { revokedAt: new Date() },
    });
  }
  clearAdminAuthCookies(res);
  res.json({ success: true, message: "Admin logged out successfully" });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.collabefy_refresh || req.body?.refreshToken;

  if (!refreshToken) {
    res.status(401).json({
      success: false,
      error: { code: "NO_REFRESH_TOKEN", message: "No refresh token provided" },
    });
    return;
  }

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    clearAuthCookies(res);
    res.status(401).json({
      success: false,
      error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token expired or invalid" },
    });
    return;
  }

  const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: hash },
    include: { user: true },
  });

  if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
    clearAuthCookies(res);
    res.status(401).json({
      success: false,
      error: { code: "REFRESH_TOKEN_REVOKED", message: "Session expired or revoked" },
    });
    return;
  }

  // Revoke old token and issue new pair (rotation)
  await prisma.refreshToken.update({
    where: { id: storedToken.id },
    data: { revokedAt: new Date() },
  });

  const newPayload = { userId: storedToken.user.id, email: storedToken.user.email, role: storedToken.user.role };
  const newAccessToken = generateAccessToken(newPayload);
  const { token: newRefreshToken, hash: newRefreshHash } = generateRefreshToken(newPayload);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  await prisma.refreshToken.create({
    data: {
      userId: storedToken.user.id,
      tokenHash: newRefreshHash,
      expiresAt,
      ipAddress: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
    },
  });

  setAuthCookies(res, newAccessToken, newRefreshToken);

  res.json({
    success: true,
    data: {
      accessToken: newAccessToken,
    },
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.collabefy_refresh;
  if (refreshToken) {
    const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hash },
      data: { revokedAt: new Date() },
    });
  }

  clearAuthCookies(res);

  res.json({
    success: true,
    message: "Logged out successfully",
  });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Not authenticated" },
    });
    return;
  }

  let user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: {
      creatorProfile: true,
      brandProfile: true,
      adminProfile: true,
    },
  });

  if (!user) {
    res.status(404).json({
      success: false,
      error: { code: "USER_NOT_FOUND", message: "User not found" },
    });
    return;
  }

  if (user.role === "CREATOR" && !user.creatorProfile?.creatorCode) {
    await ensureCreatorProfileAndCode(user.id);
    user = (await prisma.user.findUnique({
      where: { id: user.id },
      include: { creatorProfile: true, brandProfile: true, adminProfile: true },
    }))!;
  }

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        creatorProfile: user.creatorProfile,
        brandProfile: user.brandProfile,
        adminProfile: user.adminProfile,
      },
    },
  });
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Not authenticated" } });
    return;
  }

  const data = updateProfileSchema.parse(req.body);

  if (req.user.role === "CREATOR") {
    const updated = await prisma.creatorProfile.update({
      where: { userId: req.user.userId },
      data: {
        fullName: data.fullName,
        displayName: data.displayName,
        avatarUrl: data.avatarUrl,
        bio: data.bio,
        walletAddress: data.walletAddress,
        stripeAccountId: data.stripeAccountId,
        socialAccounts: data.socialAccounts,
        portfolioLinks: data.portfolioLinks,
      },
    });
    await logAccountActivity({
      userId: req.user.userId,
      creatorCode: updated.creatorCode,
      action: "PROFILE_UPDATED",
      req,
    });
    res.json({ success: true, data: updated });
    return;
  }

  if (req.user.role === "BRAND") {
    const updated = await prisma.brandProfile.update({
      where: { userId: req.user.userId },
      data: {
        companyName: data.companyName,
        logoUrl: data.logoUrl,
        website: data.website,
        industry: data.industry,
      },
    });
    res.json({ success: true, data: updated });
    return;
  }

  res.json({ success: true, message: "Profile updated" });
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);

    if (!isMailConfigured()) {
      res.status(503).json({
        success: false,
        error: {
          code: "MAIL_UNAVAILABLE",
          message: "We are sorry, we can't send this email right now. Please contact our support team for password recovery assistance.",
        },
      });
      return;
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { creatorProfile: true },
    });

    if (user && user.status !== "SUSPENDED") {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await logAccountActivity({
        userId: user.id,
        creatorCode: user.creatorProfile?.creatorCode,
        action: "PASSWORD_RESET_REQUESTED",
        req,
      });

      const baseFrontendUrl = (config.frontendUrl || "http://localhost:3000").replace(/\/$/, "");
      const resetUrl = `${baseFrontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const creatorName =
        user.creatorProfile?.displayName ||
        user.creatorProfile?.fullName ||
        user.username ||
        user.email.split("@")[0];

      const mailContent = buildPasswordResetEmail({
        creatorName,
        resetUrl,
        expiresMinutes: 60,
      });

      // Dispatch asynchronously so response timing cannot reveal whether an email exists
      sendMail({
        to: user.email,
        subject: mailContent.subject,
        text: mailContent.text,
        html: mailContent.html,
      }).catch((err) => console.warn("[PASSWORD_RESET_MAIL_WARN]", err?.message));
    }

    // Generic response to prevent email enumeration
    res.json({
      success: true,
      message: "If an account exists for that email, a password reset link has been dispatched.",
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = resetPasswordSchema.parse(req.body);
    if (data.passwordConfirmation && data.password !== data.passwordConfirmation) {
      res.status(400).json({
        success: false,
        error: { code: "PASSWORD_MISMATCH", message: "Passwords do not match" },
      });
      return;
    }

    const tokenHash = crypto.createHash("sha256").update(data.token).digest("hex");
    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { creatorProfile: true } } },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
      res.status(400).json({
        success: false,
        error: { code: "INVALID_OR_EXPIRED_TOKEN", message: "Reset token is invalid or has expired." },
      });
      return;
    }

    const newHash = await hashPassword(data.password);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newHash },
      });
      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      });
      // Revoke all active refresh tokens on password change
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await logAccountActivity({
      userId: resetRecord.userId,
      creatorCode: resetRecord.user.creatorProfile?.creatorCode,
      action: "PASSWORD_CHANGED",
      req,
    });

    const creatorName =
      resetRecord.user.creatorProfile?.displayName ||
      resetRecord.user.creatorProfile?.fullName ||
      resetRecord.user.username ||
      resetRecord.user.email.split("@")[0];
    const confirmMail = buildPasswordChangedEmail({ creatorName });
    sendMail({
      to: resetRecord.user.email,
      subject: confirmMail.subject,
      text: confirmMail.text,
      html: confirmMail.html,
    }).catch((err) => console.warn("[PASSWORD_CHANGED_MAIL_WARN]", err?.message));

    res.json({
      success: true,
      message: "Password has been reset successfully. You may now sign in.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyActivity(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Not authenticated" } });
    return;
  }

  const activities = await prisma.accountActivity.findMany({
    where: { userId: req.user.userId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  res.json({ success: true, data: activities });
}
