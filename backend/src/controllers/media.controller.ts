import { Request, Response, NextFunction } from "express";
import {
  MAX_UPLOAD_SIZE_BYTES,
  saveCampaignMedia,
  scanOrphanedMedia,
  cleanupOrphanedMedia,
} from "../services/media.service.js";
import { logAdminActivity } from "../middleware/auditLogger.js";

const MAX_MULTIPART_BODY_BYTES = MAX_UPLOAD_SIZE_BYTES + 512 * 1024; // 512KB overhead for multipart headers/fields

function readRawRequestBody(req: Request, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on("data", (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        req.destroy();
        reject(
          new Error(
            `Upload payload exceeds maximum allowed size (${(MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)).toFixed(0)}MB).`
          )
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (!aborted) {
        resolve(Buffer.concat(chunks));
      }
    });

    req.on("error", (err) => {
      if (!aborted) {
        reject(err);
      }
    });
  });
}

export async function uploadCampaignMedia(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_CONTENT_TYPE",
          message: "Expected multipart/form-data upload request.",
        },
      });
      return;
    }

    const rawBody = await readRawRequestBody(req, MAX_MULTIPART_BODY_BYTES);
    const parsedForm = await new Response(rawBody, {
      headers: { "content-type": contentType },
    }).formData();

    const fileEntry = parsedForm.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      res.status(400).json({
        success: false,
        error: {
          code: "MISSING_FILE",
          message: "No image file provided in form data.",
        },
      });
      return;
    }

    const campaignIdRaw = parsedForm.get("campaignId");
    const mediaTypeRaw = parsedForm.get("mediaType");

    const campaignId = typeof campaignIdRaw === "string" ? campaignIdRaw : null;
    const mediaType = typeof mediaTypeRaw === "string" ? mediaTypeRaw : "thumbnail";

    const arrayBuf = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const saved = await saveCampaignMedia({
      buffer,
      originalName: fileEntry.name,
      claimedMime: fileEntry.type,
      campaignId,
      mediaType,
    });

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "MEDIA_UPLOAD",
        targetResource: "CAMPAIGN_MEDIA",
        targetId: saved.campaignId || "staging",
        newValue: {
          url: saved.url,
          mediaType: saved.mediaType,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
        },
        req,
      });
    }

    res.status(201).json({
      success: true,
      url: saved.url,
      filename: saved.filename,
      mimeType: saved.mimeType,
      size: saved.sizeBytes,
      mediaType: saved.mediaType,
      campaignId: saved.campaignId,
    });
  } catch (err: any) {
    console.error("[MEDIA_UPLOAD_ERROR]", err?.message || err);
    const isClientError =
      err?.message?.includes("exceeds") ||
      err?.message?.includes("Invalid") ||
      err?.message?.includes("Unsupported") ||
      err?.message?.includes("corrupted") ||
      err?.message?.includes("empty");

    if (isClientError) {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_UPLOAD",
          message: err.message,
        },
      });
      return;
    }

    next(err);
  }
}

export async function getOrphanedMediaReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await scanOrphanedMedia();
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

export async function triggerOrphanedMediaCleanup(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await cleanupOrphanedMedia();

    if (req.user) {
      await logAdminActivity({
        adminId: req.user.userId,
        action: "MEDIA_ORPHAN_CLEANUP",
        targetResource: "CAMPAIGN_MEDIA",
        targetId: "orphans",
        newValue: result,
        req,
      });
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
