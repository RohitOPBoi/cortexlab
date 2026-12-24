"use client";

import { StudioDialog } from "./StudioDialog";
import { ComparisonProgress } from "./ComparisonProgress";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import styles from "./Studio.module.css";

import { RefreshCw, LockKeyhole, Upload, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  getApiBaseUrl,
  uploadDesignComparison,
  validateUploadDimensions,
  validateUploadFile,
} from "@/lib/apiClient";
import type { BackendHealth, CompareResponse } from "@/types/comparison";

// Let each transition read clearly even when the local model is already resident.
const dwell = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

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
  const active = useRef(true);
  const requests = useRef({ A: 0, B: 0 });
  const pending = useRef<AbortController | null>(null);
  const warmup = useRef<Promise<boolean> | null>(null);
  const warming = useRef<AbortController | null>(null);
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready">("idle");
  const { reducedMotion } = usePrefersReducedMotion();
  const [preparing, setPreparing] = useState({ A: false, B: false });
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      warming.current?.abort();
      pending.current?.abort();
    };
  }, []);
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [previewA, setPreviewA] = useState<string | null>(null);
  const [previewB, setPreviewB] = useState<string | null>(null);
  const [liveOptIn, setLiveOptIn] = useState(false);
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<"model" | "images" | null>(null);
  const submitting = phase !== null;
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

  function loadModel() {
    if (warmup.current) return warmup.current;
    const controller = new AbortController();
    warming.current = controller;
    setModelState("loading");
    warmup.current = Promise.all([
      fetch(`${getApiBaseUrl()}/warmup`, {
        method: "POST",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      }).then(async response => response.ok && (await response.json()).ready === true).catch(() => false),
      dwell(reducedMotion ? 0 : 850),
    ]).then(([ready]) => {
      if (!active.current || controller.signal.aborted) return false;
      setModelState(ready ? "ready" : "idle");
      if (!ready) {
        warmup.current = null;
        setError("Could not load the local model. Check the connection and try again.");
      }
      return ready;
    });
    return warmup.current;
  }

  async function handleSelectFile(side: "A" | "B", file: File | null) {
    setError(null);
    if (!file || submitting) return;
    const request = ++requests.current[side];
    setPreparing(prev => ({ ...prev, [side]: false }));
    if (side === "A") {
      setFileA(null);
      setPreviewA(null);
    } else {
      setFileB(null);
      setPreviewB(null);
    }
    const validationError = validateUploadFile(file, `Design ${side}`);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (backendHealth.ok) void loadModel();
    setPreparing(prev => ({ ...prev, [side]: true }));
    const [dimError] = await Promise.all([
      validateUploadDimensions(file, `Design ${side}`),
      dwell(reducedMotion ? 0 : 480),
    ]);
    if (!active.current || request !== requests.current[side]) return;
    setPreparing(prev => ({ ...prev, [side]: false }));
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
    if (submitting) return;
    if (!fileA || !fileB) {
      setError("Please choose both Design A and Design B images.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setError(null);
    if (modelState !== "ready") {
      setPhase("model");
      if (!(await loadModel())) {
        if (active.current && !signal.aborted) setPhase(null);
        return;
      }
    }
    if (!active.current || signal.aborted) return;
    setPhase("images");
    const [result] = await Promise.all([
      uploadDesignComparison(fileA, fileB, {
        liveOptIn: backendHealth.live_compare && liveOptIn,
        videoTitle: title,
        signal,
      }),
      dwell(reducedMotion ? 0 : 850),
    ]);
    if (!active.current || signal.aborted) return;

    if (!result.ok) {
      setPhase(null);
      setError(result.error);
      return;
    }

    // Clone blob URLs for parent retention so modal cleanup does not revoke them
    const persistentA = URL.createObjectURL(fileA);
    const persistentB = URL.createObjectURL(fileB);
    onComparisonReady(result.data, persistentA, persistentB);
    onClose();
  }

  function cancelComparison() {
    if (modelState === "loading") {
      warming.current?.abort();
      warmup.current = null;
      setModelState("idle");
    }
    pending.current?.abort();
    pending.current = null;
    setPhase(null);
  }

  const progress = phase ?? (modelState === "loading" ? "model" : null);
  return (
    <StudioDialog aria-labelledby="upload-modal-title" onDismiss={progress ? cancelComparison : onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--ink)]/18 bg-[var(--paper)] p-5 shadow-2xl"
      >
        {progress && <ComparisonProgress
          phase={progress}
          onCancel={cancelComparison}
          detail={progress === "model" ? "Preparing the image and title encoders on this device." :
            "Checking visual quality at thumbnail size."}
        />}
        <div hidden={Boolean(progress)}>
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--ink)]/10 pb-3">
          <div>
            <h2
              id="upload-modal-title"
              className="font-serif text-xl text-[var(--ink)]"
            >
              Compare a design pair
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Choose or drop two thumbnails. PNG, JPEG or WebP, up to 8 MiB, 8192 px and 16 MP each.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="rounded-md border border-[var(--ink)]/15 p-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Backend Status Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ink)]/10 bg-[var(--well)] px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                !backendHealth.ok ? "bg-[var(--negative)]" : modelState === "loading" ? "motion-safe:animate-pulse bg-[var(--accent)]" : "bg-[var(--positive)]"
              }`}
              aria-hidden="true"
            />
            <span role="status">{!backendHealth.ok ? "Local API unavailable" :
              modelState === "ready" ? "Local model ready" : "Ready to compare on this device"}</span>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshHealth()}
            className="inline-flex items-center gap-1 rounded border border-[var(--ink)]/15 px-2 py-1 font-mono text-[10px] text-[var(--muted)] hover:text-[var(--ink)]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Check again
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className={styles.videoTitle}>
            <span>Video title <small>Optional</small></span>
            <input name="video_title" value={title} onChange={e => setTitle(e.target.value)} maxLength={200}
              placeholder="Add a title to compare how well each thumbnail fits" />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UploadDropZone
              side="A"
              preparing={preparing.A}
              file={fileA}
              previewUrl={previewA}
              onFileChange={(f) => handleSelectFile("A", f)}
            />
            <UploadDropZone
              side="B"
              preparing={preparing.B}
              file={fileB}
              previewUrl={previewB}
              onFileChange={(f) => handleSelectFile("B", f)}
            />
          </div>

          {/* Non-paid default guard */}
          <div className="rounded-lg border border-[var(--ink)]/10 bg-[var(--well)] p-3 text-xs text-[var(--muted)]">
            {backendHealth.live_compare ? (
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={liveOptIn}
                  onChange={(e) => setLiveOptIn(e.target.checked)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <span>
                  <strong className="text-[var(--ink)]">
                    Explicitly request live model inference
                  </strong>{" "}
                  (may transfer images to a remote GPU and incur charges).
                </span>
              </label>
            ) : (
              <div className="flex items-center gap-2">
                <LockKeyhole
                  className="h-4 w-4 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>
                  Your images stay on this device. The model compares thumbnail quality. The brain map is simulated.
                </span>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--negative)]/40 bg-[var(--negative)]/10 px-3 py-2 text-xs text-[var(--negative)]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--ink)]/15 px-3.5 py-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!backendHealth.ok || !fileA || !fileB || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--paper)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? "Comparing…" : "Run comparison"}
            </button>
          </div>
        </form>
        </div>
      </div>
    </StudioDialog>
  );
}

function UploadDropZone({
  side,
  preparing,
  file,
  previewUrl,
  onFileChange,
}: {
  side: "A" | "B";
  preparing: boolean;
  file: File | null;
  previewUrl: string | null;
  onFileChange: (file: File | null) => void;
}) {
  const inputId = `upload-design-${side.toLowerCase()}`;
  const accent = side === "A" ? "text-[var(--positive)]" : "text-[var(--negative)]";

  return (
    <div className="rounded-lg border border-dashed border-[var(--ink)]/20 bg-[var(--well)] p-3 focus-within:outline-2 focus-within:outline-[var(--accent)]"
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        onFileChange(event.dataTransfer.files[0] ?? null);
      }}
    >
      <label htmlFor={inputId} className="block cursor-pointer">
        <div className="mb-2 flex items-center justify-between">
          <span className={`font-mono text-xs font-semibold ${accent}`}>
            Thumbnail {side}
          </span>
          <span className="font-mono text-[10px] text-[var(--muted)]">
            {file ? `${(file.size / 1024).toFixed(0)} KB` : "PNG / JPG / WebP"}
          </span>
        </div>
        {preparing ? (
          <div role="status" className={styles.preparing}>Preparing thumbnail {side}</div>
        ) : previewUrl ? (
          <div className="relative aspect-video w-full overflow-hidden rounded border border-[var(--ink)]/10 bg-[var(--ground)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`Selected Design ${side} preview`}
              className="h-full w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center rounded border border-[var(--ink)]/8 bg-[var(--ground)] text-center">
            <Upload className="mb-1.5 h-5 w-5 text-[var(--muted)]" aria-hidden="true" />
            <span className="text-xs text-[var(--muted)]">
              Choose thumbnail {side}
            </span>
          </div>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => { onFileChange(e.target.files?.[0] ?? null); e.target.value = ""; }}
          className="sr-only"
        />
      </label>
    </div>
  );
}
