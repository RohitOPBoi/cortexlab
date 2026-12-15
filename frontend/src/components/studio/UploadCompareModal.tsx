"use client";

import { StudioDialog } from "./StudioDialog";

import { RefreshCw, ShieldAlert, Upload, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import {
  uploadDesignComparison,
  validateUploadDimensions,
  validateUploadFile,
} from "@/lib/apiClient";
import type { BackendHealth, CompareResponse } from "@/types/comparison";

interface UploadCompareModalProps {
  open: boolean;
  onClose: () => void;
  backendHealth: BackendHealth;
  onRefreshHealth: () => Promise<void>;
  onComparisonReady: (
    comparison: CompareResponse,
    previewUrlA: string,
    previewUrlB: string,
  ) => void;
}

export function UploadCompareModal({
  open,
  onClose,
  backendHealth,
  onRefreshHealth,
  onComparisonReady,
}: UploadCompareModalProps) {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [previewA, setPreviewA] = useState<string | null>(null);
  const [previewB, setPreviewB] = useState<string | null>(null);
  const [liveOptIn, setLiveOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clean up object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      if (previewA) URL.revokeObjectURL(previewA);
    };
  }, [previewA]);

  useEffect(() => {
    return () => {
      if (previewB) URL.revokeObjectURL(previewB);
    };
  }, [previewB]);

  if (!open) return null;

  async function handleSelectFile(side: "A" | "B", file: File | null) {
    setError(null);
    if (!file) return;
    const validationError = validateUploadFile(file, `Design ${side}`);
    if (validationError) {
      setError(validationError);
      return;
    }
    const dimError = await validateUploadDimensions(file, `Design ${side}`);
    if (dimError) {
      setError(dimError);
      return;
    }
    const url = URL.createObjectURL(file);
    if (side === "A") {
      setFileA(file);
      setPreviewA(url);
    } else {
      setFileB(file);
      setPreviewB(url);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!fileA || !fileB) {
      setError("Please choose both Design A and Design B images.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await uploadDesignComparison(fileA, fileB, {
      liveOptIn: backendHealth.live_compare && liveOptIn,
    });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    // Clone blob URLs for parent retention so modal cleanup does not revoke them
    const persistentA = URL.createObjectURL(fileA);
    const persistentB = URL.createObjectURL(fileB);
    onComparisonReady(result.data, persistentA, persistentB);
    onClose();
  }

  return (
    <StudioDialog aria-labelledby="upload-modal-title" onDismiss={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#f2efe9]/18 bg-[#111318] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#f2efe9]/10 pb-3">
          <div>
            <h2
              id="upload-modal-title"
              className="font-serif text-xl text-[#f2efe9]"
            >
              Compare Custom Design Pair
            </h2>
            <p className="text-xs text-[#a8a49c]">
              Same-origin /api/cortex/compare workflow (single-frame PNG, JPEG, or WebP; up to 8 MB, 8192 px, 16 MP)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="rounded-md border border-[#f2efe9]/15 p-1.5 text-[#a8a49c] hover:text-[#f2efe9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Backend Status Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f2efe9]/10 bg-[#0d0f13] px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                backendHealth.ok ? "bg-[#4fd1c5]" : "bg-[#f6876c]"
              }`}
              aria-hidden="true"
            />
            <span className="text-[#d4d0c7]">{backendHealth.message}</span>
            <span className="font-mono text-[10px] text-[#706d66]">
              mock_gpu={String(backendHealth.mock_gpu)} · live_enabled=
              {String(backendHealth.live_enabled)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshHealth()}
            className="inline-flex items-center gap-1 rounded border border-[#f2efe9]/15 px-2 py-1 font-mono text-[10px] text-[#a8a49c] hover:text-[#f2efe9]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Recheck /health
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UploadDropZone
              side="A"
              file={fileA}
              previewUrl={previewA}
              onFileChange={(f) => handleSelectFile("A", f)}
            />
            <UploadDropZone
              side="B"
              file={fileB}
              previewUrl={previewB}
              onFileChange={(f) => handleSelectFile("B", f)}
            />
          </div>

          {/* Non-paid default guard */}
          <div className="rounded-lg border border-[#f2efe9]/10 bg-[#0d0f13] p-3 text-xs text-[#a8a49c]">
            {backendHealth.live_compare ? (
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={liveOptIn}
                  onChange={(e) => setLiveOptIn(e.target.checked)}
                  className="mt-0.5 accent-[#e2c275]"
                />
                <span>
                  <strong className="text-[#f2efe9]">
                    Explicitly request live model inference
                  </strong>{" "}
                  (optional opt-in; unchecked uses deterministic non-paid comparison).
                </span>
              </label>
            ) : (
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 shrink-0 text-[#e2c275]"
                  aria-hidden="true"
                />
                <span>
                  Live GPU inference is disabled (MOCK_GPU=true, LIVE_GPU_ENABLED=false).
                  Uploads use deterministic RGB synthetic comparison with zero paid actions.
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#f6876c]/40 bg-[#f6876c]/10 px-3 py-2 text-xs text-[#f6876c]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#f2efe9]/15 px-3.5 py-2 text-xs font-medium text-[#a8a49c] hover:text-[#f2efe9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!backendHealth.ok || !fileA || !fileB || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e2c275] px-4 py-2 text-xs font-semibold text-[#0a0b0d] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? "Comparing…" : "Run /compare"}
            </button>
          </div>
        </form>
      </div>
    </StudioDialog>
  );
}

function UploadDropZone({
  side,
  file,
  previewUrl,
  onFileChange,
}: {
  side: "A" | "B";
  file: File | null;
  previewUrl: string | null;
  onFileChange: (file: File | null) => void;
}) {
  const inputId = `upload-design-${side.toLowerCase()}`;
  const accent = side === "A" ? "text-[#4fd1c5]" : "text-[#f6876c]";

  return (
    <div className="rounded-lg border border-dashed border-[#f2efe9]/20 bg-[#0d0f13] p-3">
      <label htmlFor={inputId} className="block cursor-pointer">
        <div className="mb-2 flex items-center justify-between">
          <span className={`font-mono text-xs font-semibold ${accent}`}>
            Design {side} ({side === "A" ? "+" : "−"})
          </span>
          <span className="font-mono text-[10px] text-[#706d66]">
            {file ? `${(file.size / 1024).toFixed(0)} KB` : "PNG / JPG / WebP"}
          </span>
        </div>
        {previewUrl ? (
          <div className="relative aspect-[3/2] w-full overflow-hidden rounded border border-[#f2efe9]/10 bg-[#090a0d]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`Selected Design ${side} preview`}
              className="h-full w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex aspect-[3/2] w-full flex-col items-center justify-center rounded border border-[#f2efe9]/8 bg-[#090a0d] text-center">
            <Upload className="mb-1.5 h-5 w-5 text-[#706d66]" aria-hidden="true" />
            <span className="text-xs text-[#a8a49c]">
              Choose Design {side} image
            </span>
          </div>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
          className="sr-only"
        />
      </label>
    </div>
  );
}
