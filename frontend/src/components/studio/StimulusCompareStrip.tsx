"use client";

import { StudioDialog } from "./StudioDialog";

import { Columns2, Expand, SplitSquareHorizontal, X } from "lucide-react";
import React, { useState } from "react";
import type { PresetMeta, PreviewMode } from "@/types/comparison";

interface StimulusCompareStripProps {
  imageAUrl: string;
  imageBUrl: string;
  labelA: string;
  labelB: string;
  notesA?: string;
  notesB?: string;
  preset?: PresetMeta | null;
  activeLightbox: "A" | "B" | null;
  onOpenLightbox: (side: "A" | "B" | null) => void;
}

export function StimulusCompareStrip({
  imageAUrl,
  imageBUrl,
  labelA,
  labelB,
  notesA,
  notesB,
  preset,
  activeLightbox,
  onOpenLightbox,
}: StimulusCompareStripProps) {
  const [mode, setMode] = useState<PreviewMode>("side-by-side");
  const [wipePercent, setWipePercent] = useState(50);

  return (
    <section
      aria-label="Design A and Design B visual stimuli"
      className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-normal tracking-tight text-[#f2efe9]">
            {preset ? preset.title : "Custom Comparison Pair"}
          </h2>
          <p className="text-xs text-[#a8a49c]">
            {preset
              ? preset.subtitle
              : "Uploaded Design A and Design B stimulus pair"}
          </p>
        </div>

        <div
          role="group"
          aria-label="Stimulus comparison layout"
          className="inline-flex max-w-full flex-wrap items-center rounded-lg border border-[#f2efe9]/12 bg-[#0b0d11] p-0.5 text-xs"
        >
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
                onClick={() => setMode(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  active
                    ? "bg-[#1c2029] text-[#f2efe9]"
                    : "text-[#a8a49c] hover:text-[#f2efe9]"
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {mode === "side-by-side" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StimulusCard
            side="A"
            label={labelA}
            notes={notesA}
            src={imageAUrl}
            onZoom={() => onOpenLightbox("A")}
          />
          <StimulusCard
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
          <div className="relative aspect-[3/2] w-full overflow-hidden rounded-lg border border-[#f2efe9]/12 bg-[#0a0b0d]">
            {/* Design B sits as base layer */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageBUrl}
              alt={labelB}
              className="h-full w-full object-contain select-none"
            />
            {/* Design A clipped on left up to wipePercent */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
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
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#e2c275] shadow-[0_0_12px_rgba(226,194,117,0.65)]"
              style={{ left: `${wipePercent}%` }}
            />
            <span className="absolute top-2.5 left-2.5 rounded bg-[#0a0b0d]/85 px-2 py-0.5 font-mono text-[11px] text-[#4fd1c5]">
              A (+)
            </span>
            <span className="absolute top-2.5 right-2.5 rounded bg-[#0a0b0d]/85 px-2 py-0.5 font-mono text-[11px] text-[#f6876c]">
              B (−)
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label
              htmlFor="stimulus-wipe-slider"
              className="font-mono text-[11px] text-[#a8a49c]"
            >
              Wipe A/B
            </label>
            <input
              id="stimulus-wipe-slider"
              type="range"
              min={0}
              max={100}
              value={wipePercent}
              onChange={(e) => setWipePercent(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-[#e2c275]"
            />
            <span className="w-10 text-right font-mono text-[11px] text-[#f2efe9]">
              {wipePercent}%
            </span>
          </div>
        </div>
      )}

      {(mode === "focus-a" || mode === "focus-b") && (
        <StimulusCard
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
            className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-xl border border-[#f2efe9]/20 bg-[#111318] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                    activeLightbox === "A"
                      ? "bg-[#4fd1c5]/15 text-[#4fd1c5]"
                      : "bg-[#f6876c]/15 text-[#f6876c]"
                  }`}
                >
                  Design {activeLightbox}
                </span>
                <span className="text-sm font-medium text-[#f2efe9]">
                  {activeLightbox === "A" ? labelA : labelB}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenLightbox(null)}
                className="inline-flex items-center gap-1 rounded-md border border-[#f2efe9]/15 px-2.5 py-1 text-xs text-[#a8a49c] hover:text-[#f2efe9]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Close (Esc)
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLightbox === "A" ? imageAUrl : imageBUrl}
              alt={activeLightbox === "A" ? labelA : labelB}
              className="max-h-[76vh] w-full rounded-lg border border-[#f2efe9]/10 bg-[#0a0b0d] object-contain"
            />
          </div>
        </StudioDialog>
      )}
    </section>
  );
}

function StimulusCard({
  side,
  label,
  notes,
  src,
  onZoom,
}: {
  side: "A" | "B";
  label: string;
  notes?: string;
  src: string;
  onZoom: () => void;
}) {
  const accentText = side === "A" ? "text-[#4fd1c5]" : "text-[#f6876c]";
  const accentBorder =
    side === "A" ? "border-[#4fd1c5]/25" : "border-[#f6876c]/25";

  return (
    <article
      className={`group min-w-0 overflow-hidden rounded-lg border ${accentBorder} bg-[#0d0f13]`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#f2efe9]/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`shrink-0 whitespace-nowrap font-mono text-xs font-semibold ${accentText}`}>
            {side === "A" ? "DESIGN A (+)" : "DESIGN B (−)"}
          </span>
          <span className="truncate text-xs text-[#a8a49c]">{label}</span>
        </div>
        <button
          type="button"
          onClick={onZoom}
          aria-label={`Inspect ${label} full size`}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-[#f2efe9]/12 px-2 py-0.5 text-[11px] text-[#a8a49c] hover:border-[#e2c275]/50 hover:text-[#f2efe9]"
        >
          <Expand className="h-3 w-3" aria-hidden="true" />
          Zoom
        </button>
      </div>
      <div className="relative aspect-[3/2] w-full bg-[#090a0d]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          className="h-full w-full object-contain"
        />
      </div>
      {notes && (
        <p className="border-t border-[#f2efe9]/8 px-3 py-2 text-[11px] leading-relaxed text-[#a8a49c]">
          {notes}
        </p>
      )}
    </article>
  );
}
