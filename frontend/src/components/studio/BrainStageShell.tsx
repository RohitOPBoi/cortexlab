"use client";

import dynamic from "next/dynamic";
import React, { Component, type ReactNode } from "react";
import type { BrainStageProps } from "../brain/types";

const BrainStage = dynamic(() => import("@/components/brain/BrainStage"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--base)] text-[var(--muted)]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)]/30 border-t-[var(--accent)]" />
      <p className="font-mono text-xs tracking-wide uppercase">
        Loading fsaverage5 cortical surface…
      </p>
    </div>
  ),
});

interface BoundaryProps {
  resetKey: string;
  onFrameReady?: () => void;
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
    } else if (this.state.hasError && prevProps.onFrameReady !== this.props.onFrameReady) {
      this.props.onFrameReady?.();
    }
  }

  componentDidCatch() {
    this.props.onFrameReady?.();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--paper)] p-6 text-center"
        >
          <p className="font-serif text-lg text-[var(--ink)]">
            Cortical Surface Stage Unavailable
          </p>
          <p className="max-w-md text-xs text-[var(--muted)]">{this.state.message}</p>
          <p className="font-mono text-[11px] text-[var(--muted)]">
            Regional deltas, proxy readouts, and grounded Q&amp;A remain available.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

type BrainStageShellProps = Omit<BrainStageProps, "comparison"> & {
  comparison: BrainStageProps["comparison"] | null;
  loading: boolean;
};

export function BrainStageShell({ comparison, loading, ...props }: BrainStageShellProps) {
  if (!comparison) {
    return <p className="m-auto p-4 text-sm" role="status">{loading ? "Loading comparison…" : "Comparison unavailable"}</p>;
  }

  return (
    <BrainErrorBoundary resetKey={comparison.comparison_id} onFrameReady={props.onFrameReady}>
      <BrainStage comparison={comparison} {...props} />
    </BrainErrorBoundary>
  );
}
