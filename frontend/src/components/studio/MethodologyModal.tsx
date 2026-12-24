"use client";

import { StudioDialog } from "./StudioDialog";

import { BookOpen, X } from "lucide-react";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

export function MethodologyModal({ open, onClose }: MethodologyModalProps) {

  if (!open) return null;

  return (
    <StudioDialog aria-labelledby="methodology-modal-title" onDismiss={onClose}>
      <div
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--ink)]/18 bg-[var(--paper)] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-[var(--ink)]/10 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2
              id="methodology-modal-title"
              className="font-serif text-xl text-[var(--ink)]"
            >
              Methodology, Normalization &amp; Scope
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology dialog"
            className="rounded-md border border-[var(--ink)]/15 p-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 text-xs leading-relaxed text-[var(--ink)]">
          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">Thumbnail quality</h3>
            <p>
              Scores run from 0 to 100. A local vision model estimates visual appeal, then we check
              clarity at feed size, how strongly one subject stands out and contrast. Small sources
              and images that need cropping to 16:9 lose points. If you include a video title,
              CLIP measures how well the picture fits the title and that match counts for 35% of the score.
            </p>
            <p className="mt-2">
              We make no pick if both scores are below 30 or the gap is under four points.
              Use this recommendation to choose what to test first. Only an audience test can tell
              you how often people click. The brain simulation has no influence on the score.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">
              Image measurements
            </h3>
            <p>
              We resize each image to 256 × 256 pixels and measure its grayscale levels. Brightness is the mean,
              contrast is the standard deviation and edge density is the share of adjacent pixels that differ by
              more than 10% of the full grayscale range. When available, visual similarity is the cosine similarity
              of the 1,000 class scores from SqueezeNet. It does not measure human preference or brain activity.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">Cortical surface and atlas</h3>
            <p>
              All spatial maps project onto the shared <code className="font-mono text-[var(--accent)]">fsaverage5</code> pial
              surface (10,242 left-hemisphere vertices followed by 10,242 right-hemisphere vertices; 40,960 triangles)
              parcellated across 74 bilateral Destrieux cortical labels prefixed by <code className="font-mono">L:</code> or{" "}
              <code className="font-mono">R:</code>. Unmapped medial-wall vertices are excluded from regional summaries.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">
              Joint min-max scaling and A − B
            </h3>
            <p>
              Paired raw activation arrays share a single joint min/max normalization range per comparison, with constant
              pairs mapped to <code className="font-mono">0</code>. Every signed readout uses normalized{" "}
              <strong className="text-[var(--ink)]">Design A minus Design B</strong> on a fixed{" "}
              <code className="font-mono">[−1, +1]</code> difference legend.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">
              Research limits
            </h3>
            <p>
              CortexLab uses synthetic data or model estimates to illustrate activity on the cortical surface.
              These maps cannot measure a viewer’s brain activity, predict their preferences or support clinical decisions.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[var(--ink)]">
              Keyboard shortcuts
            </h3>
            <ul className="space-y-1 font-mono text-[11px] text-[var(--muted)]">
              <li>1–4 · Switch between presets</li>
              <li>Esc · Close an open dialog or clear the selected region</li>
              <li>Tab · Navigate controls and region rows</li>
              <li>In the viewport, press 1, 2 or 3 to show A, B or A − B. Use arrows to rotate and R to reset.</li>
            </ul>
          </div>

          <div className="border-t border-[var(--ink)]/10 pt-3">
            <a
              href="/notices/THIRD_PARTY_NOTICES.md"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-[var(--accent)] underline underline-offset-4 hover:text-[var(--ink)]"
            >
              View third-party notices and atlas credits
            </a>
          </div>
        </div>
      </div>
    </StudioDialog>
  );
}
