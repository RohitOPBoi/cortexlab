"use client";

import dynamic from "next/dynamic";
import React, { Component, type ReactNode } from "react";
import type { CompareResponse } from "@/types/comparison";

const BrainStage = dynamic(() => import("@/components/brain/BrainStage"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#0e1015] text-[#a8a49c]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#e2c275]/30 border-t-[#e2c275]" />
      <p className="font-mono text-xs tracking-wide uppercase">
        Loading fsaverage5 cortical surface…
      </p>
    </div>
  ),
});

interface BoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
  message: string;
}

class BrainErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return {
      hasError: true,
      message: error.message || "3D cortical renderer encountered an error.",
    };
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#111318] p-6 text-center"
        >
          <p className="font-serif text-lg text-[#f2efe9]">
            Cortical Surface Stage Unavailable
          </p>
          <p className="max-w-md text-xs text-[#a8a49c]">{this.state.message}</p>
          <p className="font-mono text-[11px] text-[#706d66]">
            Regional deltas, proxy readouts, and grounded Q&amp;A remain available.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface BrainStageShellProps {
  comparison: CompareResponse | null;
  loading: boolean;
  errorMessage: string | null;
  onRetry?: () => void;
}

export function BrainStageShell({
  comparison,
  loading,
  errorMessage,
  onRetry,
}: BrainStageShellProps) {
  const provenanceLabel =
    comparison?.provenance === "synthetic_demo"
      ? "SYNTHETIC DEMO · NO NEURAL INFERENCE"
      : comparison?.provenance === "precomputed_model"
        ? "PRECOMPUTED MODEL OUTPUT"
        : comparison?.provenance === "live_model"
          ? "LIVE MODEL OUTPUT"
          : "AWAITING DATA";

  return (
    <section
      aria-label="3D Cortical Surface Comparison Stage"
      className="overflow-hidden rounded-xl border border-[#f2efe9]/10 bg-[#111318]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f2efe9]/10 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#4fd1c5]" aria-hidden="true" />
          <h2 className="text-sm font-semibold tracking-tight text-[#f2efe9]">
            Cortical Pial Surface Stage
          </h2>
          {comparison && (
            <span className="rounded border border-[#f2efe9]/12 bg-[#171a21] px-2 py-0.5 font-mono text-[11px] text-[#a8a49c]">
              {comparison.model_info.mesh} · {comparison.model_info.order}
            </span>
          )}
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] tracking-wider ${
            comparison?.provenance === "synthetic_demo"
              ? "border border-[#e2c275]/35 bg-[#e2c275]/10 text-[#e2c275]"
              : "border border-[#4fd1c5]/35 bg-[#4fd1c5]/10 text-[#4fd1c5]"
          }`}
        >
          {provenanceLabel}
        </span>
      </div>

      <div className="relative h-[510px] w-full bg-[#0b0d11] sm:h-[480px] lg:h-[560px]">
        {comparison ? (
          <BrainErrorBoundary resetKey={comparison.comparison_id}>
            <BrainStage comparison={comparison} />
          </BrainErrorBoundary>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
            {loading ? (
              <>
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#e2c275]/30 border-t-[#e2c275]" />
                <p className="font-mono text-xs text-[#a8a49c]">
                  Loading validated comparison fixture…
                </p>
              </>
            ) : (
              <>
                <p className="font-serif text-lg text-[#f2efe9]">
                  {errorMessage
                    ? "Comparison fixture unavailable"
                    : "Select a preset or upload a pair"}
                </p>
                {errorMessage && (
                  <p className="max-w-md text-xs text-[#f6876c]">{errorMessage}</p>
                )}
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-1 rounded-md border border-[#f2efe9]/20 bg-[#171a21] px-3 py-1.5 text-xs font-medium text-[#f2efe9] hover:border-[#e2c275]/50"
                  >
                    Retry preset load
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {comparison && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f2efe9]/10 bg-[#0d0f14] px-4 py-2 font-mono text-[11px] text-[#a8a49c]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Model:{" "}
              <strong className="font-medium text-[#f2efe9]">
                {comparison.model_info.name}
              </strong>
            </span>
            <span>
              Normalization:{" "}
              <strong className="font-medium text-[#f2efe9]">
                {comparison.normalization.method}
              </strong>{" "}
              [{comparison.normalization.parameters.min.toFixed(3)},{" "}
              {comparison.normalization.parameters.max.toFixed(3)}]
            </span>
            <span>
              Polarity:{" "}
              <strong className="font-medium text-[#f2efe9]">
                {comparison.normalization.polarity}
              </strong>
            </span>
          </div>

        </div>
      )}
    </section>
  );
}
