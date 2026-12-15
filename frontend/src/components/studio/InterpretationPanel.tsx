"use client";

import { AlertTriangle, CheckCircle2, Compass } from "lucide-react";
import React from "react";
import type { CompareResponse } from "@/types/comparison";

interface InterpretationPanelProps {
  comparison: CompareResponse;
}

export function InterpretationPanel({ comparison }: InterpretationPanelProps) {
  const { interpretation, provenance } = comparison;
  const { preferred_design, confidence_qualifier, summary, recommendations, limitations } =
    interpretation;

  const badgeStyles =
    preferred_design === "A"
      ? "border-[#4fd1c5]/40 bg-[#4fd1c5]/12 text-[#4fd1c5]"
      : preferred_design === "B"
        ? "border-[#f6876c]/40 bg-[#f6876c]/12 text-[#f6876c]"
        : "border-[#e2c275]/40 bg-[#e2c275]/12 text-[#e2c275]";

  const verdictHeading =
    preferred_design === "INCONCLUSIVE"
      ? "Inconclusive Pair"
      : `Design ${preferred_design} Preferred`;

  return (
    <section
      aria-label="Verdict and Actionable Design Hypotheses"
      className="rounded-xl border border-[#f2efe9]/10 bg-[#111318] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#e2c275]" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-[#f2efe9]">
            Editorial Verdict &amp; Suggestions
          </h2>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${badgeStyles}`}
        >
          {verdictHeading}
        </span>
      </div>

      <div className="mb-3 rounded-lg border border-[#f2efe9]/10 bg-[#0d0f13] p-3.5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="font-serif text-lg leading-snug text-[#f2efe9]">
            {verdictHeading}
          </p>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#a8a49c]">
            {confidence_qualifier}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-[#d4d0c7]">{summary}</p>
        {provenance === "synthetic_demo" && (
          <p className="mt-2 font-mono text-[10px] text-[#e2c275]">
            Synthetic demonstration hypothesis — not derived from human fMRI or clinical trials.
          </p>
        )}
      </div>

      {/* Actionable Recommendations */}
      <div className="mb-3">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#f2efe9]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#4fd1c5]" aria-hidden="true" />
          Actionable Design Suggestions
        </h3>
        {recommendations.length > 0 ? (
          <ol className="space-y-1.5">
            {recommendations.map((rec, idx) => (
              <li
                key={`${idx}-${rec.slice(0, 24)}`}
                className="flex gap-2.5 rounded-lg border border-[#f2efe9]/8 bg-[#0d0f13] px-3 py-2 text-xs leading-relaxed text-[#d4d0c7]"
              >
                <span className="font-mono text-[11px] font-semibold text-[#e2c275]">
                  0{idx + 1}
                </span>
                <span>{rec}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-[#a8a49c]">
            No specific design revisions returned for this pair.
          </p>
        )}
      </div>

      {/* Limitations & Scientific Guardrails */}
      <div className="rounded-lg border border-[#e2c275]/20 bg-[#e2c275]/[0.04] p-3">
        <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#e2c275]">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Scope &amp; Limitations
        </h3>
        <ul className="space-y-1 text-[11px] leading-relaxed text-[#b8b4ab]">
          {limitations.map((lim, idx) => (
            <li key={`${idx}-${lim.slice(0, 20)}`}>• {lim}</li>
          ))}
          <li>
            • Cortical pial surface hypotheses only: no measured-human, subcortical, or diagnostic claims.
          </li>
        </ul>
      </div>
    </section>
  );
}
