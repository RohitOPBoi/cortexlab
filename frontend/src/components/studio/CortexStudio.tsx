"use client";

import {
  Activity,
  BookOpen,
  Sparkles,
  Upload,
  Wifi,
  WifiOff,
} from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { BrainStageShell } from "@/components/studio/BrainStageShell";
import { GroundedQaPanel } from "@/components/studio/GroundedQaPanel";
import { InterpretationPanel } from "@/components/studio/InterpretationPanel";
import { MethodologyModal } from "@/components/studio/MethodologyModal";
import { ProxyReadoutsPanel } from "@/components/studio/ProxyReadoutsPanel";
import { RegionalDeltasPanel } from "@/components/studio/RegionalDeltasPanel";
import { StimulusCompareStrip } from "@/components/studio/StimulusCompareStrip";
import { UploadCompareModal } from "@/components/studio/UploadCompareModal";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { fetchBackendHealth } from "@/lib/apiClient";
import { PRESETS, getPresetById } from "@/lib/presets";
import { validateComparison } from "@/lib/validateComparison";
import type {
  BackendHealth,
  CompareResponse,
  PresetId,
} from "@/types/comparison";

interface CustomSession {
  comparison: CompareResponse;
  previewA: string;
  previewB: string;
}

export function CortexStudio() {
  const [selectedPresetId, setSelectedPresetId] = useState<PresetId>("landing");
  const [comparison, setComparison] = useState<CompareResponse | null>(null);
  const [customSession, setCustomSession] = useState<CustomSession | null>(null);
  const [loadingPreset, setLoadingPreset] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  const [lightboxSide, setLightboxSide] = useState<"A" | "B" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    ok: false,
    status: "offline",
    live_enabled: false,
    mock_gpu: true,
    live_compare: false,
    message: "Checking local backend…",
  });

  const { reducedMotion, setOverride } = usePrefersReducedMotion();
  const presetCacheRef = useRef<Partial<Record<PresetId, CompareResponse>>>({});

  const refreshHealth = useCallback(async () => {
    const status = await fetchBackendHealth();
    setBackendHealth(status);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchBackendHealth().then((status) => {
      if (active) setBackendHealth(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Revoke previous custom blob URLs whenever customSession is replaced or unmounted
  useEffect(() => {
    if (!customSession) return;
    return () => {
      URL.revokeObjectURL(customSession.previewA);
      URL.revokeObjectURL(customSession.previewB);
    };
  }, [customSession]);

  const pendingRequest = useRef<AbortController | null>(null);
  const [requestedPresetId, setRequestedPresetId] = useState<PresetId>("landing");

  const readPreset = useCallback(async (presetId: PresetId, signal: AbortSignal) => {
    const cached = presetCacheRef.current[presetId];
    if (cached) return cached;
    const response = await fetch(getPresetById(presetId).assets.comparison, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const validated = validateComparison(await response.json());
    if (!validated.ok) throw new Error(validated.errors[0]);
    presetCacheRef.current[presetId] = validated.data;
    return validated.data;
  }, []);

  const fetchPreset = useCallback(async (presetId: PresetId) => {
    pendingRequest.current?.abort();
    const request = new AbortController();
    pendingRequest.current = request;
    const preset = getPresetById(presetId);
    return readPreset(presetId, request.signal).then((data) => {
      if (request.signal.aborted) return;
      setCustomSession(null);
      setComparison(data);
      setSelectedPresetId(presetId);
      setAnnouncement(`Loaded ${preset.title} preset.`);
    }).catch((error: unknown) => {
      if (!request.signal.aborted) {
        setLoadError(`Could not load ${preset.title}. ${error instanceof Error ? error.message : "Try again."}`);
      }
    }).finally(() => {
      if (!request.signal.aborted) setLoadingPreset(false);
    });
  }, [readPreset]);

  useEffect(() => {
    void fetchPreset("landing");
    return () => pendingRequest.current?.abort();
  }, [fetchPreset]);

  const loadPreset = useCallback((presetId: PresetId) => {
    setRequestedPresetId(presetId);
    setLoadError(null);
    setLoadingPreset(true);
    return fetchPreset(presetId);
  }, [fetchPreset]);

  // Global keyboard shortcuts: 1-4 switch presets
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (uploadOpen || methodologyOpen || lightboxSide) return;

      const index = Number(event.key) - 1;
      if (index >= 0 && index < PRESETS.length) {
        event.preventDefault();
        void loadPreset(PRESETS[index].id);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [loadPreset, uploadOpen, methodologyOpen, lightboxSide]);

  function handleCustomComparisonReady(
    nextComparison: CompareResponse,
    previewA: string,
    previewB: string,
  ) {
    pendingRequest.current?.abort();
    setLoadingPreset(false);
    setCustomSession({ comparison: nextComparison, previewA, previewB });
    setComparison(nextComparison);
    setLoadError(null);
    setAnnouncement("Loaded custom uploaded comparison.");
  }

  const activePreset = customSession ? null : getPresetById(selectedPresetId);
  const activeComparison = customSession?.comparison ?? comparison;
  const imageAUrl = customSession
    ? customSession.previewA
    : (activePreset?.assets.design_a ?? "/presets/landing/a.png");
  const imageBUrl = customSession
    ? customSession.previewB
    : (activePreset?.assets.design_b ?? "/presets/landing/b.png");

  return (
    <div
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className="min-h-screen overflow-x-hidden bg-[#0a0b0d] text-[#f2efe9]"
    >
      {/* Screen-reader live status region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Top Studio Header */}
      <header className="sm:sticky top-0 z-30 border-b border-[#f2efe9]/10 bg-[#0a0b0d]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-baseline gap-3">
            <h1 className="font-serif text-2xl tracking-tight text-[#f2efe9]">
              CortexLab
            </h1>
            <span className="hidden font-mono text-[11px] tracking-wider text-[#a8a49c] sm:inline">
              CORTICAL DESIGN COMPARISON STUDIO
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Backend capability pill */}
            <div
              title={backendHealth.message}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#f2efe9]/12 bg-[#111318] px-2.5 py-1 font-mono text-[11px] text-[#a8a49c]"
            >
              {backendHealth.ok ? (
                <Wifi className="h-3 w-3 text-[#4fd1c5]" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3 text-[#e2c275]" aria-hidden="true" />
              )}
              <span>
                {backendHealth.ok
                  ? backendHealth.mock_gpu
                    ? "API: Mock Ready"
                    : "API: Live Capable"
                  : "Offline Presets"}
              </span>
            </div>

            {/* Reduced motion toggle */}
            <button
              type="button"
              aria-pressed={reducedMotion}
              onClick={() => setOverride(!reducedMotion)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f2efe9]/12 bg-[#111318] px-2.5 py-1.5 text-xs text-[#a8a49c] hover:border-[#f2efe9]/25 hover:text-[#f2efe9]"
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{reducedMotion ? "Motion: Reduced" : "Motion: Standard"}</span>
            </button>

            <button
              type="button"
              onClick={() => setMethodologyOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f2efe9]/12 bg-[#111318] px-3 py-1.5 text-xs font-medium text-[#d4d0c7] hover:border-[#e2c275]/45 hover:text-[#f2efe9]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e2c275]" aria-hidden="true" />
              <span>Methodology</span>
            </button>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e2c275] px-3.5 py-1.5 text-xs font-semibold text-[#0a0b0d] hover:opacity-90"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compare Pair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1520px] space-y-5 px-4 py-5 sm:px-6">
        {/* Preset Selector Strip */}
        <nav aria-label="Curated comparison presets">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {PRESETS.map((preset) => {
              const isActive = !customSession && selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => void loadPreset(preset.id)}
                  className={`group rounded-xl border p-2.5 sm:p-3.5 text-left transition-colors ${
                    isActive
                      ? "border-[#e2c275]/60 bg-[#171a21]"
                      : "border-[#f2efe9]/10 bg-[#111318] hover:border-[#f2efe9]/25"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-wider text-[#e2c275]">
                      0{preset.order} · {preset.category.toUpperCase()}
                    </span>
                    <kbd className="hidden sm:inline rounded border border-[#f2efe9]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#706d66]">
                      {preset.order}
                    </kbd>
                  </div>
                  <p className="font-serif text-base text-[#f2efe9]">
                    {preset.title}
                  </p>
                  <p className="mt-0.5 hidden sm:line-clamp-1 text-xs text-[#a8a49c]">
                    {loadingPreset && requestedPresetId === preset.id ? "Loading comparison..." : preset.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Custom Session Banner */}
        {customSession && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4fd1c5]/30 bg-[#4fd1c5]/[0.06] px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#4fd1c5]" aria-hidden="true" />
              <span>
                Viewing custom comparison{" "}
                <code className="font-mono text-[#4fd1c5]">
                  {customSession.comparison.comparison_id}
                </code>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadPreset(selectedPresetId)}
              className="rounded-md border border-[#f2efe9]/20 bg-[#111318] px-2.5 py-1 text-xs text-[#f2efe9] hover:border-[#e2c275]/50"
            >
              Return to Preset 0{getPresetById(selectedPresetId).order}
            </button>
          </div>
        )}

        {/* Non-destructive error banner */}
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f6876c]/40 bg-[#f6876c]/10 px-4 py-2.5 text-xs text-[#f6876c]"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadPreset(requestedPresetId)}
              className="rounded border border-[#f6876c]/40 px-2.5 py-1 font-medium hover:bg-[#f6876c]/15"
            >
              Retry
            </button>
          </div>
        )}

        {/* Primary Split Studio Workspace */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left / Center Stage */}
          <div className="min-w-0 space-y-5 xl:col-span-7">
            <BrainStageShell
              comparison={activeComparison}
              loading={loadingPreset}
              errorMessage={loadError}
              onRetry={() => void loadPreset(requestedPresetId)}
            />

            <StimulusCompareStrip
              imageAUrl={imageAUrl}
              imageBUrl={imageBUrl}
              labelA={activePreset?.design_a_label ?? "Uploaded Design A"}
              labelB={activePreset?.design_b_label ?? "Uploaded Design B"}
              notesA={activePreset?.design_a_notes}
              notesB={activePreset?.design_b_notes}
              preset={activePreset}
              activeLightbox={lightboxSide}
              onOpenLightbox={setLightboxSide}
            />

            {activePreset && (
              <div className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4 text-xs leading-relaxed text-[#a8a49c]">
                <span className="font-mono text-[10px] tracking-wider text-[#e2c275] uppercase">
                  Research Hypothesis ·{" "}
                </span>
                <span>{activePreset.hypothesis_focus}</span>
              </div>
            )}
          </div>

          {/* Right Analytical & Interpretation Rail */}
          <div className="min-w-0 space-y-5 xl:col-span-5">
            {activeComparison ? (
              <>
                <InterpretationPanel comparison={activeComparison} />
                <ProxyReadoutsPanel comparison={activeComparison} />
                <RegionalDeltasPanel comparison={activeComparison} />
                <GroundedQaPanel
                  key={activeComparison.comparison_id}
                  comparison={activeComparison}
                  preset={activePreset}
                  backendHealth={backendHealth}
                  canUseBackendForCurrent={
                    backendHealth.ok &&
                    (Boolean(customSession) ||
                      activeComparison.comparison_id.startsWith("synthetic-"))
                  }
                  onStatusAnnouncement={setAnnouncement}
                />
              </>
            ) : (
              <div className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-6 text-center text-xs text-[#a8a49c]">
                {loadingPreset
                  ? "Validating comparison payload…"
                  : "Analytical readouts will appear once a valid comparison payload is loaded."}
              </div>
            )}
          </div>
        </div>
      </main>

      <UploadCompareModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        backendHealth={backendHealth}
        onRefreshHealth={refreshHealth}
        onComparisonReady={handleCustomComparisonReady}
      />

      <MethodologyModal
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />

      <footer className="mt-8 border-t border-[#f2efe9]/10 bg-[#0a0b0d] px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-[#706d66]">
          <span>
            CortexLab · fsaverage5 cortical pial surface · Synthetic &amp; hypothesis readouts only (no measured-human, subcortical, or diagnostic claims)
          </span>
          <a
            href="/notices/THIRD_PARTY_NOTICES.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#a8a49c] underline underline-offset-4 hover:text-[#e2c275]"
          >
            Third-Party Notices
          </a>
        </div>
      </footer>
    </div>
  );
}
