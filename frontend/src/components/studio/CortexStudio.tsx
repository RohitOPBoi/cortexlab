"use client";

import {
  Activity, ArrowUpRight, BookOpen, Download, Moon, PanelLeft, Plus, Sun,
} from "lucide-react";
import Link from "next/link";
import styles from "./Studio.module.css";
import type { BrainStageActions } from "../brain/types";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { BrainStageShell } from "@/components/studio/BrainStageShell";
import { ComparisonProgress } from "@/components/studio/ComparisonProgress";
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

export function CortexStudio({ initialPreset = "landing", openUpload = false }: {
  initialPreset?: PresetId;
  openUpload?: boolean;
}) {
  const [lightTheme, setLightTheme] = useState(false);
  const [inspector, setInspector] = useState("Inspector");
  const [collapsed, setCollapsed] = useState(false);
  const [region, setRegion] = useState<string | null>(null);
  const surface = useRef<BrainStageActions>(null);
  const inspectorPane = useRef<HTMLDivElement>(null);
  const reviewPane = useRef<HTMLElement>(null);
  const [refresh, setRefresh] = useState<{ phase: "brain" | "preset"; upload?: boolean } | null>(null);
  const reveal = useRef<number | undefined>(undefined);
  function selectRegion(id: string | null) {
    setRegion(id);
    if (id) {
      setInspector("Inspector");
      inspectorPane.current?.scrollTo(0, 0);
    }
  }
  const firstPreset = useRef(initialPreset);
  const [selectedPresetId, setSelectedPresetId] = useState<PresetId>(initialPreset);
  const [comparison, setComparison] = useState<CompareResponse | null>(null);
  const [customSession, setCustomSession] = useState<CustomSession | null>(null);
  const [loadingPreset, setLoadingPreset] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  const [lightboxSide, setLightboxSide] = useState<"A" | "B" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(openUpload);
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
  const finishRefresh = useCallback(() => {
    clearTimeout(reveal.current);
    reveal.current = window.setTimeout(() => {
      setRefresh(previous => previous === refresh ? null : previous);
    }, reducedMotion ? 0 : refresh?.upload ? 850 : 480);
  }, [reducedMotion, refresh]);

  useEffect(() => () => clearTimeout(reveal.current), []);

  function showReview() {
    setInspector("Inspector");
    setRegion(null);
    inspectorPane.current?.scrollTo(0, 0);
    reviewPane.current?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }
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

  // The last four uploaded pairs live only in memory in this tab.
  const [history, setHistory] = useState<CustomSession[]>([]);
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const active = urls.current;
    return () => active.forEach(url => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    const inUse = new Set([...history, customSession].flatMap(pair => pair ? [pair.previewA, pair.previewB] : []));
    for (const url of urls.current) {
      if (!inUse.has(url)) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
    }
  }, [history, customSession]);

  function openSession(pair: CustomSession) {
    pendingRequest.current?.abort();
    setLoadingPreset(false);
    setCustomSession(pair);
    setRefresh({ phase: "brain", upload: true });
    setRegion(null);
    setInspector("Inspector");
    inspectorPane.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    setCollapsed(false);
    setLoadError(null);
    setAnnouncement("Loaded custom uploaded comparison.");
  }

  const pendingRequest = useRef<AbortController | null>(null);
  const [requestedPresetId, setRequestedPresetId] = useState<PresetId>(initialPreset);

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

  const fetchPreset = useCallback(async (presetId: PresetId, switching = false) => {
    pendingRequest.current?.abort();
    const request = new AbortController();
    pendingRequest.current = request;
    const preset = getPresetById(presetId);
    return readPreset(presetId, request.signal).then((data) => {
      if (request.signal.aborted) return;
      setCustomSession(null);
      setComparison(data);
      setSelectedPresetId(presetId);
      if (switching) {
        setRefresh({ phase: "brain" });
        setRegion(null);
        setInspector("Inspector");
        inspectorPane.current?.scrollTo(0, 0);
      }
      const path = new URL(window.location.href);
      path.searchParams.set("preset", presetId);
      path.searchParams.delete("upload");
      if (path.href !== window.location.href) window.history.replaceState(null, "", path);
      setAnnouncement(`Loaded ${preset.title} preset.`);
    }).catch((error: unknown) => {
      if (!request.signal.aborted) {
        setRefresh(null);
        setLoadError(`Could not load ${preset.title}. ${error instanceof Error ? error.message : "Try again."}`);
      }
    }).finally(() => {
      if (!request.signal.aborted) setLoadingPreset(false);
    });
  }, [readPreset]);

  useEffect(() => {
    void fetchPreset(firstPreset.current);
    return () => pendingRequest.current?.abort();
  }, [fetchPreset]);

  const loadPreset = useCallback((presetId: PresetId) => {
    setRequestedPresetId(presetId);
    setLoadError(null);
    setLoadingPreset(true);
    setRefresh({ phase: "preset" });
    return fetchPreset(presetId, true);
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
    const pair = { comparison: nextComparison, previewA, previewB };
    urls.current.add(previewA);
    urls.current.add(previewB);
    setHistory(previous => [pair, ...previous].slice(0, 4));
    openSession(pair);
  }

  const activePreset = customSession ? null : getPresetById(selectedPresetId);
  const activeComparison = customSession?.comparison ?? comparison;
  const review = activeComparison?.thumbnail_review;
  const imageAUrl = customSession
    ? customSession.previewA
    : (activePreset?.assets.design_a ?? "/presets/landing/a.png");
  const imageBUrl = customSession
    ? customSession.previewB
    : (activePreset?.assets.design_b ?? "/presets/landing/b.png");


  function exportReport() {
    if (!activeComparison) return;
    const file = new Blob([JSON.stringify(activeComparison)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `cortexlab-${activeComparison.comparison_id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <div className={styles.studio} data-reduced-motion={reducedMotion} data-light={lightTheme} data-collapsed={collapsed} data-refreshing={Boolean(refresh)}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      <header className={styles.header}>
        <Link prefetch={false} href="/" className={styles.brand}>
          <span className={styles.mark} aria-hidden="true" />
          CortexLab
        </Link>
        <span className={styles.sectionName}>Thumbnail studio</span>
        <div className={styles.headerTools}>
          <button type="button" title="Methodology" aria-label="Methodology" onClick={() => setMethodologyOpen(true)}>
            <BookOpen size={16} /><span>Methodology</span>
          </button>
          <button type="button" title="Export comparison JSON" aria-label="Export comparison JSON" onClick={exportReport} disabled={!activeComparison}>
            <Download size={16} /><span>Export</span>
          </button>
          <button type="button" title={lightTheme ? "Dark theme" : "Light theme"} aria-label={lightTheme ? "Dark theme" : "Light theme"} onClick={() => setLightTheme(!lightTheme)}>
            {lightTheme ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button type="button" className={styles.primary} onClick={() => setUploadOpen(true)}>
            <Plus size={16} strokeWidth={2.5} /> Compare Pair
          </button>
        </div>
      </header>

      <main className={styles.workspace}>
        <aside className={styles.library} aria-label="Experiment library">
          <nav aria-label="Curated comparison presets">
            <h2 className={styles.eyebrow}>Examples</h2>
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-current={!customSession && selectedPresetId === preset.id ? "page" : undefined}
                aria-busy={loadingPreset && requestedPresetId === preset.id}
                onClick={() => void loadPreset(preset.id)}
              >
                <kbd>0{preset.order}</kbd>{preset.title}
              </button>
            ))}
          </nav>
          {history.length > 0 && (
            <details className={styles.recent}>
              <summary>Recent pairs · This tab ({history.length})</summary>
              {history.map((pair, i) => (
                <button type="button" key={pair.previewA} onClick={() => openSession(pair)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" width={40} height={24} src={pair.previewA} />
                  Pair {history.length - i}
                </button>
              ))}
              <button type="button" onClick={() => setHistory([])}>Clear history</button>
            </details>
          )}
          {customSession && (
            <div className={styles.custom}>
              <p>Viewing custom comparison {customSession.comparison.comparison_id}</p>
              <button type="button" onClick={() => void loadPreset(selectedPresetId)}>Return to Preset 0{getPresetById(selectedPresetId).order}</button>
            </div>
          )}
          <StimulusCompareStrip
            pick={review?.pick}
            imageAUrl={imageAUrl}
            imageBUrl={imageBUrl}
            labelA={activePreset?.design_a_label ?? "Uploaded Design A"}
            labelB={activePreset?.design_b_label ?? "Uploaded Design B"}
            notesA={activePreset?.design_a_notes}
            notesB={activePreset?.design_b_notes}
            activeLightbox={lightboxSide}
            onOpenLightbox={setLightboxSide}
          />
        </aside>

        <section className={styles.center} aria-label="Comparison workspace">
          <div className={styles.titleRow}>
            <button
              type="button" title="Toggle experiment library" aria-label="Toggle experiment library"
              aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
            ><PanelLeft size={18} /></button>
            <div>
              <h1>{activePreset?.title ?? "Custom Comparison Pair"}</h1>
              <p title={review?.video_title || undefined}>{activePreset?.subtitle ?? (review?.video_title || "Your thumbnails at feed size")}</p>
            </div>
            {review && <button className={styles.mobilePick} type="button" onClick={showReview}>
              {review.pick === "TIE" ? "No clear pick" : `Test ${review.pick} first`} <ArrowUpRight size={15} />
            </button>}
          </div>
          {loadError && (
            <div className={styles.error} role="alert">
              <span>{loadError}</span>
              <button type="button" onClick={() => void loadPreset(requestedPresetId)}>Retry</button>
            </div>
          )}
          <BrainStageShell
            comparison={activeComparison}
            loading={loadingPreset}
            selectedRegionId={region}
            onRegionSelect={selectRegion}
            actions={surface}
            onFrameReady={refresh?.phase === "brain" ? finishRefresh : undefined}
          />
        </section>

        <aside className={styles.inspector} aria-label="Thumbnail and cortical data" ref={reviewPane}>
          <div className={styles.tabs} role="group" aria-label="Analysis panels">
            {["Inspector", "Analysis", "Ask CortexLab"].map(name => (
              <button type="button" key={name} aria-pressed={inspector === name}
                onClick={() => { setInspector(name); inspectorPane.current?.scrollTo(0, 0); }}>
                {name}
              </button>
            ))}
          </div>
          <div className={styles.contents} ref={inspectorPane} tabIndex={0} role="region" aria-label={inspector}>
            {activeComparison && (
              <>
                <div hidden={inspector !== "Inspector"} data-selection={region !== null}>
                  {review && <section key={activeComparison.comparison_id} className={styles.review} aria-label="Thumbnail recommendation">
                    <h2 className={styles.eyebrow}>Thumbnail quality <span>Out of 100</span></h2>
                    <h3>{review.pick === "TIE" ? "No clear pick" : <>Test <em>{review.pick}</em> first</>}</h3>
                    <p>{review.summary}</p>
                    <div className={styles.scores}>
                      {(["A", "B"] as const).map(side => {
                        const score = side === "A" ? review.score_a : review.score_b;
                        return <div key={side} data-winner={review.pick === side}>
                          <span>{side}</span><div><i style={{width: `${score}%`}} /></div>
                          <strong>{score}</strong>
                        </div>;
                      })}
                    </div>
                    <p>Use these scores to choose a test. Actual clicks depend on your viewers.</p>
                    <button type="button" onClick={() => { setInspector("Analysis"); inspectorPane.current?.scrollTo(0, 0); }}>
                      See breakdown <ArrowUpRight size={15} />
                    </button>
                  </section>}
                  <ProxyReadoutsPanel comparison={activeComparison} />
                  <RegionalDeltasPanel
                    comparison={activeComparison}
                    selectedId={region}
                    onSelect={id => {
                      selectRegion(id);
                      if (id) surface.current?.focusRegion(id);
                    }}
                  />
                </div>
                <div hidden={inspector !== "Analysis"}>
                  <InterpretationPanel comparison={activeComparison} />
                  {activePreset && (
                    <div className={styles.note}>
                      <h3>Study hypothesis</h3>
                      <p>{activePreset.hypothesis_focus}</p>
                    </div>
                  )}
                </div>
                <div hidden={inspector !== "Ask CortexLab"}>
                  <GroundedQaPanel
                    key={activeComparison.comparison_id}
                    comparison={activeComparison}
                    preset={activePreset}
                    backendHealth={backendHealth}
                    canUseBackendForCurrent={backendHealth.ok && (Boolean(customSession) || activeComparison.comparison_id.startsWith("synthetic-"))}
                    onStatusAnnouncement={setAnnouncement}
                  />
                </div>
              </>
            )}
          </div>
        </aside>
      </main>

      <footer className={styles.footer}>
        <span title={backendHealth.message} data-connected={backendHealth.ok}>
          {backendHealth.ok ? backendHealth.mock_gpu ? "Local model" : "Model enabled" : "Offline Presets"}
        </span>
        <span>No measured-human, subcortical, or diagnostic claims</span>
        <button type="button" aria-pressed={reducedMotion} onClick={() => setOverride(!reducedMotion)}>
          <Activity size={13} />{reducedMotion ? "Motion: Reduced" : "Motion: Standard"}
        </button>
        <a href="/notices/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener noreferrer">Notices</a>
      </footer>

      {refresh && (
        <div className={styles.refresh}>
          <ComparisonProgress phase={refresh.phase}
            detail={refresh.phase === "preset" ? getPresetById(requestedPresetId).title :
              "Updating the simulated view across 148 regions."}
            onCancel={refresh.phase === "preset" ? () => {
              pendingRequest.current?.abort();
              setLoadingPreset(false);
              setRefresh(null);
            } : () => setRefresh(null)}
          />
        </div>
      )}

      {uploadOpen && (
        <UploadCompareModal
          open onClose={() => setUploadOpen(false)}
          backendHealth={backendHealth} onRefreshHealth={refreshHealth} onComparisonReady={handleCustomComparisonReady}
        />
      )}
      <MethodologyModal open={methodologyOpen} onClose={() => setMethodologyOpen(false)} />
    </div>
  );
}
