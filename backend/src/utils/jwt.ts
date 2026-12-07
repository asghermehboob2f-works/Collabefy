import jwt from "jsonwebtoken";
import { Response } from "express";
import crypto from "crypto";
import { config } from "../config/env.js";

export type AuthRealm = "user" | "admin";

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  realm?: AuthRealm;
}

const ADMIN_ACCESS_SECRET =
  process.env.ADMIN_JWT_SECRET || `${config.jwtAccessSecret}::admin-realm`;
const ADMIN_REFRESH_SECRET =
  process.env.ADMIN_JWT_REFRESH_SECRET || `${config.jwtRefreshSecret}::admin-realm`;

export function generateAccessToken(payload: TokenPayload): string {
  return jwt.sign(
    { ...payload, realm: "user" },
    config.jwtAccessSecret,
    { expiresIn: "15m", audience: "collabefy:user" }
  );
}

export function generateAdminAccessToken(payload: TokenPayload): string {
  return jwt.sign(
    { ...payload, realm: "admin" },
    ADMIN_ACCESS_SECRET,
    { expiresIn: "8h", audience: "collabefy:admin" }
  );
}

export function generateRefreshToken(payload: TokenPayload): { token: string; hash: string } {
  const nonce = crypto.randomBytes(16).toString("hex");
  const token = jwt.sign(
    { ...payload, realm: "user", jti: nonce },
    config.jwtRefreshSecret,
    { expiresIn: "7d", audience: "collabefy:user" }
  );
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function generateAdminRefreshToken(payload: TokenPayload): { token: string; hash: string } {
  const nonce = crypto.randomBytes(16).toString("hex");
  const token = jwt.sign(
    { ...payload, realm: "admin", jti: nonce },
    ADMIN_REFRESH_SECRET,
    { expiresIn: "7d", audience: "collabefy:admin" }
  );
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtAccessSecret, {
      audience: "collabefy:user",
    }) as TokenPayload;
    if (decoded.realm && decoded.realm !== "user") return null;
    return { ...decoded, realm: "user" };
  } catch {
    return null;
  }
}

export function verifyAdminAccessToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, ADMIN_ACCESS_SECRET, {
      audience: "collabefy:admin",
    }) as TokenPayload;
    if (decoded.realm !== "admin") return null;
    return { ...decoded, realm: "admin" };
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtRefreshSecret, {
      audience: "collabefy:user",
    }) as TokenPayload;
    return { ...decoded, realm: "user" };
  } catch {
    return null;
  }
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken?: string): void {
  const isProduction = config.isProduction;

  res.cookie("collabefy_access", accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    domain: config.cookieDomain,
    maxAge: 15 * 60 * 1000, // 15 mins
    path: "/",
  });

  if (refreshToken) {
    res.cookie("collabefy_refresh", refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      domain: config.cookieDomain,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: "/",
    });
  }
}

export function setAdminAuthCookies(res: Response, accessToken: string, refreshToken?: string): void {
  const isProduction = config.isProduction;

  res.cookie("collabefy_admin_token", accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    domain: config.cookieDomain,
    maxAge: 8 * 60 * 60 * 1000, // 8 hours
    path: "/",
  });

  if (refreshToken) {
    res.cookie("collabefy_admin_refresh", refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      domain: config.cookieDomain,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });
  }
}

export function clearAuthCookies(res: Response): void {
  const isProduction = config.isProduction;

  res.clearCookie("collabefy_access", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    domain: config.cookieDomain,
    path: "/",
  });

  res.clearCookie("collabefy_refresh", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    domain: config.cookieDomain,
    path: "/",
  });
}

export function clearAdminAuthCookies(res: Response): void {
  const isProduction = config.isProduction;

  res.clearCookie("collabefy_admin_token", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    domain: config.cookieDomain,
    path: "/",
  });

  res.clearCookie("collabefy_admin_refresh", {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    domain: config.cookieDomain,
    path: "/",
  });
}
