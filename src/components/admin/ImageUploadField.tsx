"use client";

import React, { useState, useRef, useEffect } from "react";
import { Upload, X, Loader2, CheckCircle2, AlertCircle, ImageOff } from "lucide-react";

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  aspectRatio?: "square" | "video" | "banner";
  helperText?: string;
  required?: boolean;
  campaignId?: string;
  mediaType?: "brand-logo" | "thumbnail" | "banner";
}

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export function ImageUploadField({
  label,
  value,
  onChange,
  aspectRatio = "video",
  helperText = "JPG, PNG, WebP or GIF up to 5MB",
  required = false,
  campaignId,
  mediaType = "thumbnail",
}: ImageUploadFieldProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset stale error states whenever the bound URL changes externally (e.g. switching campaigns or selecting presets)
  useEffect(() => {
    setUploadError(null);
    setPreviewError(false);
  }, [value]);

  const aspectClass = {
    square: "aspect-square max-w-[120px]",
    video: "aspect-[16/9] max-w-[340px]",
    banner: "aspect-[21/9] max-w-[420px]",
  }[aspectRatio];

  const uploadFile = (file: File) => {
    if (isUploading) return;

    const validMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : false;
    const validExt = ALLOWED_EXTENSIONS.test(file.name || "");

    if (!validMime && !validExt) {
      setUploadError("Unsupported file type. Please select a JPG, JPEG, PNG, WebP, or GIF image.");
      return;
    }

    if (file.size === 0) {
      setUploadError("Selected file is empty or corrupted.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setUploadError(
        `File exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
      );
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setUploadError(null);
    setPreviewError(false);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("mediaType", mediaType);
    if (campaignId) {
      formData.append("campaignId", campaignId);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/v1/media/upload", true);
    xhr.withCredentials = true;

    if (typeof window !== "undefined") {
      const token =
        localStorage.getItem("collabefy_admin_token") ||
        localStorage.getItem("collabefy_token");
      if (token) {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      setIsUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.success && data.url) {
        setPreviewError(false);
        setUploadError(null);
        onChange(data.url);
      } else {
        const errMsg =
          data?.error?.message ||
          data?.error ||
          data?.message ||
          `Image upload failed (HTTP ${xhr.status})`;
        setUploadError(errMsg);
      }
    };

    xhr.onerror = () => {
      setIsUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setUploadError("Network error while uploading image. Please check your connection and try again.");
    };

    xhr.send(formData);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      uploadFile(file);
    }
  };

  const handleClear = () => {
    onChange("");
    setUploadError(null);
    setPreviewError(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-mono text-text-subtle uppercase block">
          {label} {required && <span className="text-danger">*</span>}
        </label>
        <button
          type="button"
          onClick={() => setShowUrlInput(!showUrlInput)}
          className="text-[11px] font-mono text-accent hover:underline focus:outline-none"
        >
          {showUrlInput ? "Use File Upload" : "Enter External URL"}
        </button>
      </div>

      {showUrlInput ? (
        <div className="space-y-2">
          <input
            type="url"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setUploadError(null);
              setPreviewError(false);
            }}
            placeholder="https://images.example.com/photo.jpg"
            className="w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-xs font-mono text-text placeholder:text-text-subtle focus:outline-none focus:border-accent"
          />
        </div>
      ) : (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            disabled={isUploading}
            className="hidden"
          />

          {value ? (
            <div className="relative group rounded-lg overflow-hidden border border-border bg-surface-2">
              <div className={`w-full ${aspectClass} overflow-hidden bg-black/20 flex items-center justify-center relative`}>
                {isUploading ? (
                  <div className="flex flex-col items-center gap-2 p-3 text-center">
                    <Loader2 className="w-6 h-6 text-accent animate-spin" />
                    <span className="text-xs font-mono text-text-muted">
                      Uploading... {uploadProgress > 0 ? `${uploadProgress}%` : ""}
                    </span>
                  </div>
                ) : previewError ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-text-subtle">
                    <ImageOff className="w-6 h-6 text-danger/70" />
                    <span className="text-[11px] font-mono text-danger">Preview unavailable</span>
                  </div>
                ) : (
                  <img
                    key={value}
                    src={value}
                    alt={label}
                    className="w-full h-full object-cover"
                    onLoad={() => {
                      setPreviewError(false);
                      setUploadError(null);
                    }}
                    onError={() => {
                      setPreviewError(true);
                      setUploadError("Failed to render preview. Check image URL or upload a new image.");
                    }}
                  />
                )}
              </div>

              {/* Action Overlay */}
              {!isUploading && (
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="rounded-md bg-surface-1 border border-border px-3 py-1.5 text-xs font-mono font-medium text-text hover:bg-surface-3 transition-colors flex items-center gap-1.5 shadow"
                  >
                    <Upload className="w-3.5 h-3.5 text-accent" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-md bg-danger/20 border border-danger/40 px-3 py-1.5 text-xs font-mono font-medium text-danger hover:bg-danger/30 transition-colors flex items-center gap-1.5 shadow"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => !isUploading && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border-2 border-dashed ${
                isDragging ? "border-accent bg-surface-2" : "border-border hover:border-accent/60 bg-surface-2/40 hover:bg-surface-2"
              } p-4 flex flex-col items-center justify-center cursor-pointer transition-all ${aspectClass} text-center`}
            >
              {isUploading ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 text-accent animate-spin" />
                  <span className="text-xs font-mono text-text-muted">
                    Uploading securely... {uploadProgress > 0 ? `${uploadProgress}%` : ""}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="p-2 rounded-full bg-surface-3 text-text-subtle">
                    <Upload className="w-5 h-5 text-accent" />
                  </div>
                  <div className="text-xs font-medium text-text">
                    Click to browse or drop image
                  </div>
                  <div className="text-[11px] text-text-muted font-mono">
                    {helperText}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {uploadError && (
        <div className="flex items-center gap-1.5 text-xs text-danger font-mono mt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      {value && !uploadError && !previewError && (
        <div className="flex items-center gap-1 text-[11px] font-mono text-text-subtle truncate">
          <CheckCircle2 className="w-3 h-3 text-accent shrink-0" />
          <span className="truncate">{value}</span>
        </div>
      )}
    </div>
  );
}
