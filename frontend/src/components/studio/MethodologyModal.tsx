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
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#f2efe9]/18 bg-[#111318] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#f2efe9]/10 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#e2c275]" aria-hidden="true" />
            <h2
              id="methodology-modal-title"
              className="font-serif text-xl text-[#f2efe9]"
            >
              Methodology, Normalization &amp; Scope
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology dialog"
            className="rounded-md border border-[#f2efe9]/15 p-1.5 text-[#a8a49c] hover:text-[#f2efe9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 text-xs leading-relaxed text-[#d4d0c7]">
          <div>
            <h3 className="mb-1 font-semibold text-[#f2efe9]">
              1. Cortical Surface &amp; Atlas
            </h3>
            <p>
              All spatial maps project onto the shared <code className="font-mono text-[#e2c275]">fsaverage5</code> pial
              surface (10,242 left-hemisphere vertices followed by 10,242 right-hemisphere vertices; 40,960 triangles)
              parcellated across 74 bilateral Destrieux cortical labels prefixed by <code className="font-mono">L:</code> or{" "}
              <code className="font-mono">R:</code>. Unmapped medial-wall vertices are excluded from regional summaries.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[#f2efe9]">
              2. Joint Min-Max &amp; A − B Polarity
            </h3>
            <p>
              Paired raw activation arrays share a single joint min/max normalization range per comparison, with constant
              pairs mapped to <code className="font-mono">0</code>. Every signed readout uses normalized{" "}
              <strong className="text-[#f2efe9]">Design A minus Design B</strong> on a fixed{" "}
              <code className="font-mono">[−1, +1]</code> difference legend.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[#f2efe9]">
              3. Scientific &amp; Research Boundaries
            </h3>
            <p>
              CortexLab is a design-research comparison tool. Outputs are synthetic demonstrations or cortical surface
              model hypotheses only — never measured human fMRI/EEG responses, subcortical estimates, or clinical/diagnostic
              claims.
            </p>
          </div>

          <div>
            <h3 className="mb-1 font-semibold text-[#f2efe9]">
              4. Keyboard Shortcuts
            </h3>
            <ul className="space-y-1 font-mono text-[11px] text-[#a8a49c]">
              <li>1–4 : Switch between the four offline presets</li>
              <li>Esc : Close open lightbox, upload, or methodology dialog</li>
              <li>Tab : Navigate interactive controls and region rows</li>
            </ul>
          </div>

          <div className="border-t border-[#f2efe9]/10 pt-3">
            <a
              href="/notices/THIRD_PARTY_NOTICES.md"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-[#e2c275] underline underline-offset-4 hover:text-[#f2efe9]"
            >
              View Third-Party Notices &amp; Atlas Attributions (/notices/THIRD_PARTY_NOTICES.md)
            </a>
          </div>
        </div>
      </div>
    </StudioDialog>
  );
}
