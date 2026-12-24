"use client";

import { StudioDialog } from "./StudioDialog";

import { Columns2, Expand, SplitSquareHorizontal, X } from "lucide-react";
import React, { useRef, useState } from "react";
import styles from "./Studio.module.css";
import type { PreviewMode } from "@/types/comparison";

interface StimulusCompareStripProps {
  pick?: "A" | "B" | "TIE";
  imageAUrl: string;
  imageBUrl: string;
  labelA: string;
  labelB: string;
  notesA?: string;
  notesB?: string;
  activeLightbox: "A" | "B" | null;
  onOpenLightbox: (side: "A" | "B" | null) => void;
}

export function StimulusCompareStrip({
  pick,
  imageAUrl,
  imageBUrl,
  labelA,
  labelB,
  notesA,
  notesB,
  activeLightbox,
  onOpenLightbox,
}: StimulusCompareStripProps) {
  const [mode, setMode] = useState<PreviewMode>("side-by-side");
  const [wipeSeed, setWipeSeed] = useState(50);
  const wipeValueRef = useRef(50);
  const wipeLayerRef = useRef<HTMLDivElement>(null);
  const wipeTrackRef = useRef<HTMLDivElement>(null);
  const wipeLabelRef = useRef<HTMLSpanElement>(null);

  const handleWipeChange = (val: number) => {
    wipeValueRef.current = val;
    if (wipeLayerRef.current) {
      wipeLayerRef.current.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
    }
    if (wipeTrackRef.current) {
      wipeTrackRef.current.style.transform = `translate3d(${val}%, 0, 0)`;
    }
    if (wipeLabelRef.current) {
      wipeLabelRef.current.textContent = `${val}%`;
    }
  };

  return (
    <section
      aria-label="Design A and Design B visual stimuli"
      className={styles.stimuli}
    >
      <div className={styles.stimHeader}>
        <h2 className={styles.eyebrow}>Feed preview</h2>
        <div role="group" aria-label="Stimulus comparison layout">
          {(
            [
              { id: "side-by-side", label: "Side by Side", icon: Columns2 },
              { id: "wipe", label: "Split Wipe", icon: SplitSquareHorizontal },
              { id: "focus-a", label: "Focus A", icon: null },
              { id: "focus-b", label: "Focus B", icon: null },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (mode === "wipe" && item.id !== "wipe") {
                    setWipeSeed(wipeValueRef.current);
                  }
                  setMode(item.id);
                }}
                aria-label={item.label}
                title={item.label}
              >
                {Icon ? <Icon size={14} aria-hidden="true" /> : item.label.slice(-1)}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "side-by-side" && (
        <div className={styles.pair}>
          <StimulusCard
            selected={pick === "A"}
            side="A"
            label={labelA}
            notes={notesA}
            src={imageAUrl}
            onZoom={() => onOpenLightbox("A")}
          />
          <StimulusCard
            selected={pick === "B"}
            side="B"
            label={labelB}
            notes={notesB}
            src={imageBUrl}
            onZoom={() => onOpenLightbox("B")}
          />
        </div>
      )}

      {mode === "wipe" && (
        <div className="space-y-2.5">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[var(--ink)]/12 bg-[var(--ground)]">
            {/* Design B sits as base layer */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageBUrl}
              alt={labelB}
              className="h-full w-full object-contain select-none"
            />
            {/* Design A clipped on left up to wipeSeed / direct DOM drag updates */}
            <div
              ref={wipeLayerRef}
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - wipeSeed}% 0 0)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageAUrl}
                alt={labelA}
                className="h-full w-full object-contain select-none"
              />
            </div>
            {/* Divider line */}
            <div
              ref={wipeTrackRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ transform: `translate3d(${wipeSeed}%, 0, 0)` }}
            >
              <div className="absolute inset-y-0 left-0 w-0.5 bg-[var(--accent)] shadow-[0_0_12px_rgba(226,194,117,0.65)]" />
            </div>
            <span className="absolute top-2.5 left-2.5 rounded bg-[var(--ground)]/85 px-2 py-0.5 font-mono text-[11px] text-[var(--positive)]">
              A
            </span>
            <span className="absolute top-2.5 right-2.5 rounded bg-[var(--ground)]/85 px-2 py-0.5 font-mono text-[11px] text-[var(--negative)]">
              B
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label
              htmlFor="stimulus-wipe-slider"
              className="font-mono text-[11px] text-[var(--muted)]"
            >
              Wipe A/B
            </label>
            <input
              id="stimulus-wipe-slider"
              type="range"
              min={0}
              max={100}
              defaultValue={wipeSeed}
              onChange={(e) => handleWipeChange(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-[var(--accent)]"
            />
            <span
              ref={wipeLabelRef}
              className="w-10 text-right font-mono text-[11px] text-[var(--ink)]"
            >
              {wipeSeed}%
            </span>
          </div>
        </div>
      )}

      {(mode === "focus-a" || mode === "focus-b") && (
        <StimulusCard
          selected={pick === (mode === "focus-a" ? "A" : "B")}
          side={mode === "focus-a" ? "A" : "B"}
          label={mode === "focus-a" ? labelA : labelB}
          notes={mode === "focus-a" ? notesA : notesB}
          src={mode === "focus-a" ? imageAUrl : imageBUrl}
          onZoom={() => onOpenLightbox(mode === "focus-a" ? "A" : "B")}
        />
      )}

      {activeLightbox && (
        <StudioDialog
          aria-label={`Expanded preview of Design ${activeLightbox}`}
          onDismiss={() => onOpenLightbox(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-xl border border-[var(--ink)]/20 bg-[var(--paper)] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                    activeLightbox === "A"
                      ? "bg-[var(--positive)]/15 text-[var(--positive)]"
                      : "bg-[var(--negative)]/15 text-[var(--negative)]"
                  }`}
                >
                  Design {activeLightbox}
                </span>
                <span className="text-sm font-medium text-[var(--ink)]">
                  {activeLightbox === "A" ? labelA : labelB}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenLightbox(null)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--ink)]/15 px-2.5 py-1 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Close (Esc)
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLightbox === "A" ? imageAUrl : imageBUrl}
              alt={activeLightbox === "A" ? labelA : labelB}
              className="max-h-[76vh] w-full rounded-lg border border-[var(--ink)]/10 bg-[var(--ground)] object-contain"
            />
          </div>
        </StudioDialog>
      )}
    </section>
  );
}

function StimulusCard({
  selected,
  side,
  label,
  notes,
  src,
  onZoom,
}: {
  selected: boolean;
  side: "A" | "B";
  label: string;
  notes?: string;
  src: string;
  onZoom: () => void;
}) {
  const caption = label.replace(/^Design [AB] — /, "");
  return (
    <article data-winner={selected}>
      <button type="button" className={styles.preview} onClick={onZoom} aria-label={`Inspect ${side} ${caption} full size`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} />
        <span>
          <strong style={{ color: side === "A" ? "var(--positive)" : "var(--negative)" }}>{side}</strong>{" "}
          <span>{caption}</span>
          <Expand size={13} aria-hidden="true" />
        </span>
      </button>
      {notes && <details><summary>Design notes</summary><p>{notes}</p></details>}
    </article>
  );
}
