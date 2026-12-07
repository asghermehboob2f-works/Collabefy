import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "../database/prisma.js";

// Deterministic project root uploads directory (persists outside .next and backend/dist)
export const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, "../../../uploads");

// Legacy Next.js public/uploads directory (for cleanup/fallback compatibility)
export const LEGACY_PUBLIC_UPLOAD_ROOT = path.resolve(__dirname, "../../../public/uploads");

export const MAX_UPLOAD_SIZE_BYTES =
  (parseInt(process.env.MAX_UPLOAD_SIZE_MB || "5", 10) || 5) * 1024 * 1024;

export type CampaignMediaType = "brand-logo" | "thumbnail" | "banner";

const VALID_MEDIA_TYPES = new Set<CampaignMediaType>(["brand-logo", "thumbnail", "banner"]);

const MAGIC_SIGNATURES: Array<{
  mime: string;
  ext: string;
  match: (buf: Buffer) => boolean;
}> = [
  {
    mime: "image/jpeg",
    ext: ".jpg",
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: "image/png",
    ext: ".png",
    match: (buf) =>
      buf.length >= 8 &&
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: "image/webp",
    ext: ".webp",
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP",
  },
  {
    mime: "image/gif",
    ext: ".gif",
    match: (buf) =>
      buf.length >= 6 &&
      (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
        buf.subarray(0, 6).toString("ascii") === "GIF89a"),
  },
];

export function normalizeMediaType(raw?: string | null): CampaignMediaType {
  if (raw && VALID_MEDIA_TYPES.has(raw as CampaignMediaType)) {
    return raw as CampaignMediaType;
  }
  return "thumbnail";
}

export function sanitizeCampaignId(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    return null;
  }
  if (trimmed === "_staging" || trimmed === "." || trimmed === "..") {
    return null;
  }
  return trimmed;
}

export function detectVerifiedImageType(
  buffer: Buffer,
  claimedMime?: string
): { mime: string; ext: string } {
  if (!buffer || buffer.length < 12) {
    throw new Error("Uploaded file is empty or corrupted.");
  }

  const detected = MAGIC_SIGNATURES.find((sig) => sig.match(buffer));
  if (!detected) {
    throw new Error(
      "Invalid or corrupted image file. Only valid JPG, JPEG, PNG, WebP, and GIF images are allowed."
    );
  }

  // If browser provided a MIME type, verify it's an image MIME type and not a spoofed executable
  if (claimedMime && claimedMime !== "application/octet-stream") {
    const normalizedClaimed = claimedMime.toLowerCase().trim();
    if (!normalizedClaimed.startsWith("image/")) {
      throw new Error(`Unsupported MIME type: ${claimedMime}`);
    }
  }

  return { mime: detected.mime, ext: detected.ext };
}

export function resolveSafePath(root: string, relativePath: string): string {
  const cleaned = relativePath.replace(/^[/\\]+/, "");
  const resolved = path.resolve(root, cleaned);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid file path: path traversal detected.");
  }
  return resolved;
}

export function isManagedUploadUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/uploads/")) return false;
  // Reject protocol-relative or query-injected paths
  if (trimmed.startsWith("//") || trimmed.includes("..")) return false;
  return true;
}

export function urlToRelativePath(url: string): string {
  const cleanUrl = url.split("?")[0].split("#")[0].trim();
  return cleanUrl.replace(/^\/uploads\//, "");
}

export async function ensureUploadDirectories(): Promise<void> {
  await fsp.mkdir(path.join(UPLOAD_ROOT, "campaigns", "_staging"), { recursive: true });
}

export async function saveCampaignMedia(params: {
  buffer: Buffer;
  originalName?: string;
  claimedMime?: string;
  campaignId?: string | null;
  mediaType?: string | null;
}): Promise<{
  url: string;
  relativePath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: CampaignMediaType;
  campaignId: string | null;
}> {
  const { buffer, originalName, claimedMime } = params;

  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    const maxMb = (MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)).toFixed(0);
    throw new Error(
      `File size exceeds ${maxMb}MB limit (${(buffer.length / (1024 * 1024)).toFixed(2)}MB).`
    );
  }

  const verified = detectVerifiedImageType(buffer, claimedMime);
  const mediaType = normalizeMediaType(params.mediaType);
  const campaignId = sanitizeCampaignId(params.campaignId);

  const randomHex = crypto.randomBytes(8).toString("hex");
  const safeFilename = `img_${Date.now()}_${randomHex}${verified.ext}`;

  const relativeDir = campaignId
    ? path.posix.join("campaigns", campaignId, mediaType)
    : path.posix.join("campaigns", "_staging");

  const relativePath = path.posix.join(relativeDir, safeFilename);
  const targetDir = resolveSafePath(UPLOAD_ROOT, relativeDir);
  const targetFile = resolveSafePath(UPLOAD_ROOT, relativePath);

  await fsp.mkdir(targetDir, { recursive: true });
  await fsp.writeFile(targetFile, buffer);

  const publicUrl = `/uploads/${relativePath}`;

  await prisma.managedMedia.upsert({
    where: { url: publicUrl },
    create: {
      url: publicUrl,
      relativePath,
      campaignId,
      mediaType,
      originalName: originalName ? path.basename(originalName).slice(0, 180) : null,
      mimeType: verified.mime,
      sizeBytes: buffer.length,
      status: campaignId ? "ACTIVE" : "STAGING",
    },
    update: {
      relativePath,
      campaignId,
      mediaType,
      mimeType: verified.mime,
      sizeBytes: buffer.length,
      status: campaignId ? "ACTIVE" : "STAGING",
    },
  });

  return {
    url: publicUrl,
    relativePath,
    filename: safeFilename,
    mimeType: verified.mime,
    sizeBytes: buffer.length,
    mediaType,
    campaignId,
  };
}

/**
 * Promotes a _staging uploaded image into uploads/campaigns/<campaignId>/<mediaType>/
 * when a campaign is created or updated with a staging URL.
 */
export async function promoteStagingMedia(
  url: string | undefined | null,
  campaignId: string,
  mediaType: CampaignMediaType
): Promise<string | undefined> {
  if (!url) return url ?? undefined;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/uploads/campaigns/_staging/")) {
    return trimmed;
  }

  const safeCid = sanitizeCampaignId(campaignId);
  if (!safeCid) return trimmed;

  const filename = path.posix.basename(trimmed.split("?")[0]);
  if (!filename || filename.includes("..")) return trimmed;

  const oldRelative = path.posix.join("campaigns", "_staging", filename);
  const newRelative = path.posix.join("campaigns", safeCid, mediaType, filename);

  const oldPath = resolveSafePath(UPLOAD_ROOT, oldRelative);
  const newDir = resolveSafePath(UPLOAD_ROOT, path.posix.join("campaigns", safeCid, mediaType));
  const newPath = resolveSafePath(UPLOAD_ROOT, newRelative);

  try {
    await fsp.access(oldPath);
    await fsp.mkdir(newDir, { recursive: true });
    await fsp.rename(oldPath, newPath);

    const newUrl = `/uploads/${newRelative}`;

    await prisma.managedMedia.updateMany({
      where: { url: trimmed },
      data: {
        url: newUrl,
        relativePath: newRelative,
        campaignId: safeCid,
        mediaType,
        status: "ACTIVE",
      },
    });

    return newUrl;
  } catch (err: any) {
    console.warn(`[MEDIA_PROMOTE_WARN] Could not promote staging file ${trimmed}:`, err?.message);
    return trimmed;
  }
}

/**
 * Safely deletes a managed local media file ONLY if:
 * 1. It belongs to our managed /uploads/ directory (never external URLs)
 * 2. No Campaign in the database still references it
 */
export async function safeDeleteMediaIfUnreferenced(
  url?: string | null
): Promise<{ deleted: boolean; reason?: string }> {
  if (!isManagedUploadUrl(url)) {
    return { deleted: false, reason: "external_or_unmanaged" };
  }

  const normalizedUrl = url!.trim().split("?")[0];

  // Never delete if any campaign still references this exact URL
  const refCount = await prisma.campaign.count({
    where: {
      OR: [{ brandLogoUrl: normalizedUrl }, { coverImage: normalizedUrl }],
    },
  });

  if (refCount > 0) {
    return { deleted: false, reason: "still_referenced" };
  }

  const relativePath = urlToRelativePath(normalizedUrl);
  const candidates = [resolveSafePath(UPLOAD_ROOT, relativePath)];

  // Also check legacy public/uploads/ if it was a flat /uploads/<file> from before migration
  if (!relativePath.includes("/")) {
    try {
      candidates.push(resolveSafePath(LEGACY_PUBLIC_UPLOAD_ROOT, relativePath));
    } catch {}
  }

  let deletedAny = false;
  let lastError: string | null = null;

  for (const filePath of candidates) {
    try {
      await fsp.unlink(filePath);
      deletedAny = true;
    } catch (err: any) {
      if (err?.code !== "ENOENT") {
        lastError = err?.message || "Unknown unlink error";
        console.error(`[MEDIA_DELETE_ERROR] Failed to delete ${filePath}:`, err);
      }
    }
  }

  if (lastError && !deletedAny) {
    // Record failure for retry
    await prisma.managedMedia.upsert({
      where: { url: normalizedUrl },
      create: {
        url: normalizedUrl,
        relativePath,
        mediaType: "thumbnail",
        mimeType: "application/octet-stream",
        sizeBytes: 0,
        status: "PENDING_DELETE",
        deleteAttempts: 1,
        lastError,
      },
      update: {
        status: "PENDING_DELETE",
        deleteAttempts: { increment: 1 },
        lastError,
      },
    });
    return { deleted: false, reason: lastError };
  }

  await prisma.managedMedia.deleteMany({
    where: { url: normalizedUrl },
  });

  return { deleted: deletedAny, reason: deletedAny ? undefined : "already_missing" };
}

/**
 * Removes empty campaign-specific media directories after campaign deletion.
 */
export async function cleanupCampaignDirectory(campaignId: string): Promise<void> {
  const safeCid = sanitizeCampaignId(campaignId);
  if (!safeCid) return;

  const campaignDir = resolveSafePath(UPLOAD_ROOT, path.posix.join("campaigns", safeCid));
  if (!fs.existsSync(campaignDir)) return;

  const subDirs: CampaignMediaType[] = ["brand-logo", "thumbnail", "banner"];
  for (const sub of subDirs) {
    const subPath = path.join(campaignDir, sub);
    try {
      const entries = await fsp.readdir(subPath);
      if (entries.length === 0) {
        await fsp.rmdir(subPath);
      }
    } catch {}
  }

  try {
    const remaining = await fsp.readdir(campaignDir);
    if (remaining.length === 0) {
      await fsp.rmdir(campaignDir);
    }
  } catch {}
}

async function walkFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Safely scans for orphaned files & pending deletions without touching any active campaign media.
 */
export async function scanOrphanedMedia(): Promise<{
  referencedCount: number;
  orphanedFiles: Array<{ url: string; sizeBytes: number; reason: string }>;
  pendingDeletes: number;
}> {
  const campaigns = await prisma.campaign.findMany({
    select: { brandLogoUrl: true, coverImage: true },
  });

  const referencedUrls = new Set<string>();
  for (const c of campaigns) {
    if (isManagedUploadUrl(c.brandLogoUrl)) {
      referencedUrls.add(c.brandLogoUrl!.trim().split("?")[0]);
    }
    if (isManagedUploadUrl(c.coverImage)) {
      referencedUrls.add(c.coverImage!.trim().split("?")[0]);
    }
  }

  const pendingDeletes = await prisma.managedMedia.count({
    where: { status: "PENDING_DELETE" },
  });

  const campaignsDir = path.join(UPLOAD_ROOT, "campaigns");
  const diskFiles = await walkFiles(campaignsDir);
  const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;

  const orphanedFiles: Array<{ url: string; sizeBytes: number; reason: string }> = [];

  for (const filePath of diskFiles) {
    const rel = path.relative(UPLOAD_ROOT, filePath).split(path.sep).join("/");
    const url = `/uploads/${rel}`;
    if (referencedUrls.has(url)) continue;

    const stat = await fsp.stat(filePath);
    if (rel.startsWith("campaigns/_staging/") && stat.mtimeMs > twoHoursAgo) {
      // Skip recent staging files (admin might still be filling out the form)
      continue;
    }

    orphanedFiles.push({
      url,
      sizeBytes: stat.size,
      reason: rel.startsWith("campaigns/_staging/") ? "abandoned_staging" : "unreferenced_file",
    });
  }

  return {
    referencedCount: referencedUrls.size,
    orphanedFiles,
    pendingDeletes,
  };
}

/**
 * Safely deletes confirmed orphaned files and retries any pending deletions.
 */
export async function cleanupOrphanedMedia(): Promise<{
  deletedCount: number;
  retriedCount: number;
  freedBytes: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let deletedCount = 0;
  let retriedCount = 0;
  let freedBytes = 0;

  // 1. Retry any PENDING_DELETE records
  const pending = await prisma.managedMedia.findMany({
    where: { status: "PENDING_DELETE" },
  });
  for (const item of pending) {
    retriedCount++;
    const res = await safeDeleteMediaIfUnreferenced(item.url);
    if (res.deleted) {
      deletedCount++;
      freedBytes += item.sizeBytes || 0;
    } else if (res.reason && res.reason !== "already_missing" && res.reason !== "still_referenced") {
      errors.push(`${item.url}: ${res.reason}`);
    }
  }

  // 2. Scan and remove confirmed unreferenced files on disk
  const scan = await scanOrphanedMedia();
  for (const orphan of scan.orphanedFiles) {
    const res = await safeDeleteMediaIfUnreferenced(orphan.url);
    if (res.deleted) {
      deletedCount++;
      freedBytes += orphan.sizeBytes;
    } else if (res.reason && res.reason !== "already_missing" && res.reason !== "still_referenced") {
      errors.push(`${orphan.url}: ${res.reason}`);
    }
  }

  // 3. Remove empty campaign subdirectories
  const campaignsDir = path.join(UPLOAD_ROOT, "campaigns");
  if (fs.existsSync(campaignsDir)) {
    const entries = await fsp.readdir(campaignsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name !== "_staging") {
        await cleanupCampaignDirectory(entry.name);
      }
    }
  }

  return { deletedCount, retriedCount, freedBytes, errors };
}
