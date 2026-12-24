import { formatRegionId } from "@/lib/regions";
import type { CompareResponse, PresetMeta, Signal } from "@/types/comparison";

export const SIGNAL_META: Record<Signal, { label: string }> = {
  focus: { label: "Visual Focus" },
  reward: { label: "Reward Valuation" },
  emotional_pull: { label: "Emotional Pull" },
  processing_demand: { label: "Processing Demand" },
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
  const topRegions = getTopRegions(comparison, design_a.regions.length);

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

  if (/(bright|contrast|edge density|similarity|image measurements|squeezenet)/.test(q)) {
    const a = design_a.image_metrics, b = design_b.image_metrics;
    if (!a || !b) return { answer: "This comparison has no image measurements.", citations: [] };
    const features = (["brightness", "contrast", "edge_density"] as const).map(key =>
      `${key.replace("_", " ")} ${(100 * a[key]).toFixed(1)}% vs ${(100 * b[key]).toFixed(1)}%`
    );
    const similarity = comparison.visual_similarity;
    return {
      answer: `A vs B — ${features.join(", ")}.` + (similarity == null ? "" :
        ` SqueezeNet visual similarity is ${(similarity * 100).toFixed(1)}%. This describes image content and cannot predict preference.`),
      citations: ["design_a.image_metrics", "design_b.image_metrics", ...(similarity == null ? [] : ["visual_similarity"])],
    };
  }

  const review = comparison.thumbnail_review;
  if (review && /(revise|recommend|suggest|improve|next step)/.test(q)) {
    return { answer: review.suggestions.join(" "), citations: ["thumbnail_review.suggestions"] };
  }
  if (review && /(winning|winner|better|best|choose|click|which thumbnail|pick|title fit|verdict|prefer)/.test(q)) {
    const pick = review.pick === "TIE" ? "Test both." : "Test " + review.pick + " first.";
    return {
      answer: [pick, "A scored " + review.score_a + "/100 and B scored " + review.score_b + "/100.",
        review.summary, "Only an audience test can establish which one gets more clicks. The simulated brain map does not contribute to these scores."].join(" "),
      citations: ["thumbnail_review.metrics", "thumbnail_review.pick"],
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
          `${r.id} (${r.anatomicalName}): ${formatSigned(r.delta)} (${r.delta === 0 ? "equal" : r.delta > 0 ? "higher in A" : "higher in B"})`,
      )
      .join("; ");

    return {
      answer: `Strongest cortical surface divergences (A − B): ${list}. Positive values are higher in A and negative values are higher in B. ${provenanceNote}`,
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
      answer: `${meta.label} (${key}) is ${formatSigned(delta)} on the A − B scale (Design A: ${valA.toFixed(3)}, Design B: ${valB.toFixed(3)}). This label describes a group of regions. It cannot establish a viewer’s response. ${provenanceNote}`,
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
