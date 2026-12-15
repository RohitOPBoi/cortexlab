"use client";

import React from "react";
import { SIGNAL_META, formatSigned } from "@/lib/qaEngine";
import { SIGNAL_KEYS } from "@/lib/validateComparison";
import type { CompareResponse } from "@/types/comparison";

interface ProxyReadoutsPanelProps {
  comparison: CompareResponse;
}

export function ProxyReadoutsPanel({ comparison }: ProxyReadoutsPanelProps) {
  const { design_a, design_b, difference } = comparison;

  return (
    <section
      aria-label="Signed Composite Proxy Readouts"
      className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4"
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#f2efe9]">
            Signed Composite Proxy Readouts
          </h2>
          <p className="text-xs text-[#a8a49c]">
            Normalized A − B deltas across four design-research proxy axes
          </p>
        </div>
        <span className="font-mono text-[10px] text-[#706d66]">SCALE [−1, +1]</span>
      </div>

      <div className="space-y-3">
        {SIGNAL_KEYS.map((key) => {
          const meta = SIGNAL_META[key];
          const valA = design_a.composite_signals[key];
          const valB = design_b.composite_signals[key];
          const delta = difference.composite_deltas[key];
          const clamped = Math.max(-1, Math.min(1, delta));
          const widthPct = Math.abs(clamped) * 50;
          const isPositive = delta >= 0;

          return (
            <div
              key={key}
              className="rounded-lg border border-[#f2efe9]/8 bg-[#0d0f13] p-3"
              aria-label={`${meta.label}: Design A ${valA.toFixed(3)}, Design B ${valB.toFixed(3)}, A minus B delta ${formatSigned(delta)}`}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-[#f2efe9]">
                  {meta.label}
                </span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    Math.abs(delta) < 0.005
                      ? "text-[#a8a49c]"
                      : isPositive
                        ? "text-[#4fd1c5]"
                        : "text-[#f6876c]"
                  }`}
                >
                  {formatSigned(delta)}
                </span>
              </div>

              {/* Centered bipolar bar [-1, +1] */}
              <div className="relative mb-2 h-2 w-full overflow-hidden rounded-full bg-[#1a1e26]">
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-[#f2efe9]/30"
                />
                <div
                  aria-hidden="true"
                  className={`absolute top-0 bottom-0 transition-all duration-300 ${
                    isPositive ? "bg-[#4fd1c5]" : "bg-[#f6876c]"
                  }`}
                  style={{
                    left: isPositive ? "50%" : `${50 - widthPct}%`,
                    width: `${widthPct}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#a8a49c]">
                <span>A: {valA.toFixed(3)}</span>
                <span className="truncate font-sans text-[11px] text-[#706d66]">
                  {meta.interpretationHint}
                </span>
                <span>B: {valB.toFixed(3)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
