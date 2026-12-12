import { formatRegionId } from "@/lib/regions";
import type { CompareResponse, PresetMeta, Signal } from "@/types/comparison";

export const SIGNAL_META: Record<
  Signal,
  { label: string; shortLabel: string; description: string; interpretationHint: string }
> = {
  focus: {
    label: "Visual Focus",
    shortLabel: "Focus",
    description: "Attentional capture and dorsal-parietal orientation coherence.",
    interpretationHint: "Positive A − B indicates stronger focal lock in Design A.",
  },
  reward: {
    label: "Reward Valuation",
    shortLabel: "Reward",
    description: "Orbitofrontal and ventromedial aesthetic preference proxy.",
    interpretationHint: "Positive A − B favors Design A's perceived clarity and value.",
  },
  emotional_pull: {
    label: "Emotional Pull",
    shortLabel: "Emotional Pull",
    description: "Insular and cingulate cortical salience engagement.",
    interpretationHint: "Positive A − B indicates stronger affective resonance in Design A.",
  },
  processing_demand: {
    label: "Processing Demand",
    shortLabel: "Processing Demand",
    description: "Dorsolateral prefrontal and early visual load from density/clutter.",
    interpretationHint:
      "Negative A − B indicates lower cognitive effort required by Design A.",
  },
};

export function formatSigned(value: number, digits = 3): string {
  const fixed = Math.abs(value).toFixed(digits);
  if (Math.abs(value) < 0.5 * Math.pow(10, -digits)) {
    return (0).toFixed(digits);
  }
  return value > 0 ? `+${fixed}` : `−${fixed}`;
}

export function getTopRegions(comparison: CompareResponse, limit = 5) {
  return Object.entries(comparison.difference.signed_region_deltas)
    .map(([id, delta]) => ({
      ...formatRegionId(id),
      delta,
    }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, limit);
}

export interface GroundedAnswer {
  answer: string;
  citations: string[];
}

export function answerComparisonQuestion(
  question: string,
  comparison: CompareResponse,
  preset?: PresetMeta | null,
): GroundedAnswer {
  const q = question.trim().toLowerCase();
  const { interpretation, difference, design_a, design_b, normalization, provenance } =
    comparison;

  const signalOrder = (Object.keys(difference.composite_deltas) as Signal[]).sort(
    (a, b) =>
      Math.abs(difference.composite_deltas[b]) -
      Math.abs(difference.composite_deltas[a]),
  );
  const topSignal = signalOrder[0];
  const topRegions = getTopRegions(comparison, 4);

  const provenanceNote =
    provenance === "synthetic_demo"
      ? "These values come from a deterministic synthetic demonstration (not measured human fMRI/EEG)."
      : provenance === "precomputed_model"
        ? "These values come from precomputed cortical model predictions (not measured human subjects)."
        : "These values come from a live cortical model inference run (not measured human subjects).";

  if (!q) {
    return {
      answer:
        "Ask about the preferred design verdict, any of the four proxy readouts (focus, reward, emotional pull, processing demand), top diverging L:/R: regions, actionable design revisions, or normalization limits.",
      citations: [`comparison_id:${comparison.comparison_id}`],
    };
  }

  // 1. Methodology, normalization, limitations, or authenticity
  if (
    /(normaliz|min|max|polar|a-b|limit|real|human|fmri|eeg|subcortical|diagnos|synthetic|mesh|fsaverage)/.test(
      q,
    )
  ) {
    const firstLimit =
      interpretation.limitations[0] ??
      "Cortical pial surface proxy predictions only; no subcortical, clinical, or measured-human claims.";
    return {
      answer: `${provenanceNote} All vertex and regional deltas use ${normalization.method} normalization (${normalization.parameters.min.toFixed(3)} to ${normalization.parameters.max.toFixed(3)}) with polarity ${normalization.polarity}, anchored to the fixed [−1, +1] legend on the ${comparison.model_info.mesh} (${comparison.model_info.order}) cortical pial mesh. Key limitation: ${firstLimit}`,
      citations: [
        `provenance:${provenance}`,
        `normalization:${normalization.method}[${normalization.parameters.min.toFixed(3)},${normalization.parameters.max.toFixed(3)}]`,
        `mesh:${comparison.model_info.mesh}`,
      ],
    };
  }

  // 2. Regional / hemisphere questions
  if (/(region|cortex|cortical|hemisphere|left|right|lobe|area|gyrus|sulcus|l:|r:)/.test(q)) {
    const filtered =
      q.includes("left") && !q.includes("right")
        ? topRegions.filter((r) => r.hemisphere === "L")
        : q.includes("right") && !q.includes("left")
          ? topRegions.filter((r) => r.hemisphere === "R")
          : topRegions;

    const list = (filtered.length > 0 ? filtered : topRegions)
      .slice(0, 3)
      .map(
        (r) =>
          `${r.id} (${r.anatomicalName}): ${formatSigned(r.delta)} (${r.delta >= 0 ? "higher in A" : "higher in B"})`,
      )
      .join("; ");

    return {
      answer: `Strongest cortical surface divergences (A − B): ${list}. Positive values indicate higher normalized prediction in Design A; negative values indicate higher prediction in Design B.`,
      citations: (filtered.length > 0 ? filtered : topRegions)
        .slice(0, 3)
        .map((r) => `${r.id}=${formatSigned(r.delta)}`),
    };
  }

  // 3. Recommendations / next design edits
  if (/(recommend|suggest|what should|how to improve|improve|fix|next|edit|action|revise)/.test(q)) {
    const recs = interpretation.recommendations;
    const recText =
      recs.length > 0
        ? recs.map((r, idx) => `${idx + 1}. ${r}`).join(" ")
        : "Preserve the clear hierarchy of the higher-scoring variant and re-test after reducing visual crowding.";
    return {
      answer: `Actionable design hypotheses (${interpretation.preferred_design === "INCONCLUSIVE" ? "balanced pair" : `Design ${interpretation.preferred_design} preferred`}, ${interpretation.confidence_qualifier}): ${recText}`,
      citations: [
        `preferred:${interpretation.preferred_design}`,
        ...recs.slice(0, 2).map((_, i) => `recommendation_${i + 1}`),
      ],
    };
  }

  // 4. Specific composite signal questions
  const askedSignal = SIGNAL_KEYS_MATCH.find((item) => item.regex.test(q));
  if (askedSignal) {
    const key = askedSignal.key;
    const meta = SIGNAL_META[key];
    const valA = design_a.composite_signals[key];
    const valB = design_b.composite_signals[key];
    const delta = difference.composite_deltas[key];
    return {
      answer: `${meta.label} (${key}) is ${formatSigned(delta)} on the A − B scale (Design A: ${valA.toFixed(3)}, Design B: ${valB.toFixed(3)}). ${meta.interpretationHint} ${meta.description}`,
      citations: [
        `${key}_a:${valA.toFixed(3)}`,
        `${key}_b:${valB.toFixed(3)}`,
        `${key}_delta:${formatSigned(delta)}`,
      ],
    };
  }

  // 5. Verdict / winner / summary / general overview
  const presetLabel = preset ? ` for "${preset.title}"` : "";
  const topSigMeta = SIGNAL_META[topSignal];
  const topSigDelta = difference.composite_deltas[topSignal];
  const leadRegion = topRegions[0];

  return {
    answer: `Verdict${presetLabel}: ${interpretation.preferred_design === "INCONCLUSIVE" ? "Inconclusive / balanced" : `Design ${interpretation.preferred_design} preferred`} (${interpretation.confidence_qualifier}). ${interpretation.summary} The largest composite shift is ${topSigMeta.label} at ${formatSigned(topSigDelta)}, led regionally by ${leadRegion ? `${leadRegion.id} (${leadRegion.anatomicalName}, ${formatSigned(leadRegion.delta)})` : "balanced cortical surfaces"}. ${provenanceNote}`,
    citations: [
      `verdict:${interpretation.preferred_design}`,
      `${topSignal}:${formatSigned(topSigDelta)}`,
      ...(leadRegion ? [`${leadRegion.id}:${formatSigned(leadRegion.delta)}`] : []),
    ],
  };
}

const SIGNAL_KEYS_MATCH: ReadonlyArray<{ key: Signal; regex: RegExp }> = [
  { key: "focus", regex: /(focus|attention|salience)/ },
  { key: "reward", regex: /(reward|value|valuation|prefer)/ },
  { key: "emotional_pull", regex: /(emotion|pull|affect|feeling)/ },
  { key: "processing_demand", regex: /(demand|load|effort|clutter|cognitive|complex)/ },
];
