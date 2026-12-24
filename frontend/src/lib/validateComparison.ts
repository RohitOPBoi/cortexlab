import { DESTRIEUX_REGION_MAP } from "@/lib/regions";
import type { CompareResponse, Design, Region, Signal, SignalMap } from "@/types/comparison";

export const EXPECTED_VERTEX_COUNT = 20484;

export const SIGNAL_KEYS: readonly Signal[] = [
  "focus",
  "reward",
  "emotional_pull",
  "processing_demand",
];

export const CANONICAL_REGION_IDS: readonly string[] = Object.keys(
  DESTRIEUX_REGION_MAP,
)
  .sort()
  .flatMap((key) => [`L:${key}`, `R:${key}`]);

export type ValidationResult =
  | { ok: true; data: CompareResponse }
  | { ok: false; errors: string[] };

const VALUE_TOLERANCE = 1e-4;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function approxEqual(a: number, b: number, tol = VALUE_TOLERANCE): boolean {
  return Math.abs(a - b) <= tol;
}

function validateNumberArray(
  value: unknown,
  path: string,
  expectedLength: number | null,
  bounds: { min: number; max: number } | null,
  errors: string[],
): number[] {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array of finite numbers.`);
    return [];
  }
  if (expectedLength !== null && value.length !== expectedLength) {
    errors.push(`${path} expected length ${expectedLength}, received ${value.length}.`);
  }
  for (let i = 0; i < value.length; i += 1) {
    const num = value[i];
    if (!isFiniteNumber(num)) {
      errors.push(`${path}[${i}] is not a finite number.`);
      break;
    }
    if (bounds && (num < bounds.min - VALUE_TOLERANCE || num > bounds.max + VALUE_TOLERANCE)) {
      errors.push(
        `${path}[${i}] (${num}) is outside [${bounds.min}, ${bounds.max}].`,
      );
      break;
    }
  }
  return value as number[];
}

function validateSignalMap(
  value: unknown,
  path: string,
  bounds: { min: number; max: number },
  errors: string[],
): SignalMap | null {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object with composite signal keys.`);
    return null;
  }
  for (const key of SIGNAL_KEYS) {
    const val = value[key];
    if (!isFiniteNumber(val)) {
      errors.push(`${path}.${key} must be a finite number.`);
    } else if (val < bounds.min - VALUE_TOLERANCE || val > bounds.max + VALUE_TOLERANCE) {
      errors.push(
        `${path}.${key} (${val}) must be within [${bounds.min}, ${bounds.max}].`,
      );
    }
  }
  return value as unknown as SignalMap;
}

function validateRegions(
  value: unknown,
  path: string,
  errors: string[],
): Map<string, Region> {
  const regionMap = new Map<string, Region>();
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${path} must be a non-empty array of regions.`);
    return regionMap;
  }
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (!isRecord(item)) {
      errors.push(`${path}[${i}] must be an object.`);
      break;
    }
    if (typeof item.id !== "string" || !/^(L|R):.+$/.test(item.id)) {
      errors.push(`${path}[${i}].id must start with "L:" or "R:".`);
      break;
    }
    if (item.hemisphere !== "L" && item.hemisphere !== "R") {
      errors.push(`${path}[${i}].hemisphere must be "L" or "R".`);
      break;
    }
    if (typeof item.label !== "string" || item.label.length === 0) {
      errors.push(`${path}[${i}].label must be a non-empty string.`);
      break;
    }
    if (item.id !== `${item.hemisphere}:${item.label}`) {
      errors.push(
        `${path}[${i}].id ("${item.id}") does not match hemisphere:label ("${item.hemisphere}:${item.label}").`,
      );
      break;
    }
    if (!isFiniteNumber(item.mean) || item.mean < -VALUE_TOLERANCE || item.mean > 1 + VALUE_TOLERANCE) {
      errors.push(`${path}[${i}].mean must be a finite number in [0, 1].`);
      break;
    }
    if (regionMap.has(item.id)) {
      errors.push(`${path} contains duplicate region ID "${item.id}".`);
      break;
    }
    regionMap.set(item.id, item as unknown as Region);
  }
  return regionMap;
}

function validateDesign(
  value: unknown,
  path: string,
  expectedVertices: number | null,
  errors: string[],
): { design: Design | null; regionMap: Map<string, Region> } {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object.`);
    return { design: null, regionMap: new Map() };
  }
  if (value.image_metrics != null) {
    const metrics = value.image_metrics;
    if (!isRecord(metrics) || ["brightness", "contrast", "edge_density"].some((key) => {
      const metric = metrics[key];
      return !isFiniteNumber(metric) || metric < 0 || metric > 1;
    })) errors.push(`${path}.image_metrics must contain measurements between 0 and 1.`);
  }
  if (typeof value.image_reference !== "string" || value.image_reference.length === 0) {
    errors.push(`${path}.image_reference must be a non-empty string.`);
  }
  validateNumberArray(
    value.vertex_activations,
    `${path}.vertex_activations`,
    expectedVertices,
    null,
    errors,
  );
  validateNumberArray(
    value.display_activations,
    `${path}.display_activations`,
    expectedVertices,
    { min: 0, max: 1 },
    errors,
  );
  const regionMap = validateRegions(value.regions, `${path}.regions`, errors);
  validateSignalMap(
    value.composite_signals,
    `${path}.composite_signals`,
    { min: 0, max: 1 },
    errors,
  );
  return { design: value as unknown as Design, regionMap };
}

export interface ValidateOptions {
  /** Override expected vertex count for synthetic unit tests; defaults to 20484 (fsaverage5). */
  expectedVertexCount?: number | null;
  /** Override expected region IDs; defaults to all 148 canonical fsaverage5 Destrieux IDs. */
  expectedRegionIds?: readonly string[] | null;
}

export function validateComparison(
  raw: unknown,
  options: ValidateOptions = {},
): ValidationResult {
  const expectedVertexCount =
    options.expectedVertexCount === undefined
      ? EXPECTED_VERTEX_COUNT
      : options.expectedVertexCount;

  const expectedRegionIds =
    options.expectedRegionIds === undefined
      ? CANONICAL_REGION_IDS
      : options.expectedRegionIds;

  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { ok: false, errors: ["Comparison payload must be a JSON object."] };
  }

  if (raw.schema_version !== "1.0") {
    errors.push(`schema_version must be "1.0", received ${String(raw.schema_version)}.`);
  }
  if (typeof raw.comparison_id !== "string" || raw.comparison_id.trim().length === 0) {
    errors.push("comparison_id must be a non-empty string.");
  }
  if (
    raw.provenance !== "synthetic_demo" &&
    raw.provenance !== "precomputed_model" &&
    raw.provenance !== "live_model"
  ) {
    errors.push(
      `provenance must be "synthetic_demo", "precomputed_model", or "live_model".`,
    );
  }

  if (raw.thumbnail_review != null) {
    const review = raw.thumbnail_review;
    const score = (n: unknown) => isFiniteNumber(n) && Number.isInteger(n) && n >= 0 && n <= 100;
    const strings = (v: unknown) => Array.isArray(v) && v.every(item => typeof item === "string");
    if (!isRecord(review) || !["A", "B", "TIE"].includes(String(review.pick)) ||
        typeof review.summary !== "string" || typeof review.model !== "string" ||
        typeof review.video_title !== "string" || !strings(review.reasons) || !strings(review.suggestions) ||
        !score(review.score_a) || !score(review.score_b) || !Array.isArray(review.metrics) ||
        !review.metrics.every(m => isRecord(m) && typeof m.label === "string" && score(m.a) && score(m.b))) {
      errors.push("Invalid thumbnail review.");
    }
  }
  if (raw.visual_similarity != null &&
      (!isFiniteNumber(raw.visual_similarity) || raw.visual_similarity < 0 || raw.visual_similarity > 1)) {
    errors.push("visual_similarity must be between 0 and 1.");
  }
  if (!isRecord(raw.model_info)) {
    errors.push("model_info must be an object.");
  } else {
    if (typeof raw.model_info.name !== "string" || raw.model_info.name.trim().length === 0) {
      errors.push("model_info.name must be a non-empty string.");
    }
    if (raw.model_info.mesh !== "fsaverage5") {
      errors.push(`model_info.mesh must be "fsaverage5".`);
    }
    if (raw.model_info.order !== "LH_RH") {
      errors.push(`model_info.order must be "LH_RH".`);
    }
  }

  const parsedA = validateDesign(raw.design_a, "design_a", expectedVertexCount, errors);
  const parsedB = validateDesign(raw.design_b, "design_b", expectedVertexCount, errors);

  if (!isRecord(raw.difference)) {
    errors.push("difference must be an object.");
  } else {
    validateNumberArray(
      raw.difference.signed_vertex_deltas,
      "difference.signed_vertex_deltas",
      expectedVertexCount,
      { min: -1, max: 1 },
      errors,
    );
    if (!isRecord(raw.difference.signed_region_deltas)) {
      errors.push("difference.signed_region_deltas must be a record of numbers.");
    } else {
      for (const [regionKey, deltaVal] of Object.entries(
        raw.difference.signed_region_deltas,
      )) {
        if (!/^(L|R):.+$/.test(regionKey)) {
          errors.push(
            `difference.signed_region_deltas["${regionKey}"] must use "L:" or "R:" prefix.`,
          );
          break;
        }
        if (
          !isFiniteNumber(deltaVal) ||
          deltaVal < -1 - VALUE_TOLERANCE ||
          deltaVal > 1 + VALUE_TOLERANCE
        ) {
          errors.push(
            `difference.signed_region_deltas["${regionKey}"] must be a finite number in [-1, 1].`,
          );
          break;
        }
      }
    }
    validateSignalMap(
      raw.difference.composite_deltas,
      "difference.composite_deltas",
      { min: -1, max: 1 },
      errors,
    );
  }

  if (!isRecord(raw.normalization)) {
    errors.push("normalization must be an object.");
  } else {
    if (raw.normalization.method !== "joint_minmax") {
      errors.push(`normalization.method must be "joint_minmax".`);
    }
    if (raw.normalization.polarity !== "A-B") {
      errors.push(`normalization.polarity must be "A-B".`);
    }
    if (!isRecord(raw.normalization.parameters)) {
      errors.push("normalization.parameters must be an object.");
    } else {
      const { min, max } = raw.normalization.parameters;
      if (!isFiniteNumber(min) || !isFiniteNumber(max)) {
        errors.push("normalization.parameters.min and max must be finite numbers.");
      } else if (min > max) {
        errors.push("normalization.parameters.min cannot exceed max.");
      }
    }
  }

  if (!isRecord(raw.interpretation)) {
    errors.push("interpretation must be an object.");
  } else {
    if (
      raw.interpretation.preferred_design !== "A" &&
      raw.interpretation.preferred_design !== "B" &&
      raw.interpretation.preferred_design !== "INCONCLUSIVE"
    ) {
      errors.push(
        `interpretation.preferred_design must be "A", "B", or "INCONCLUSIVE".`,
      );
    }
    if (
      typeof raw.interpretation.confidence_qualifier !== "string" ||
      raw.interpretation.confidence_qualifier.trim().length === 0
    ) {
      errors.push("interpretation.confidence_qualifier must be a non-empty string.");
    }
    if (
      typeof raw.interpretation.summary !== "string" ||
      raw.interpretation.summary.trim().length === 0
    ) {
      errors.push("interpretation.summary must be a non-empty string.");
    }
    if (
      !Array.isArray(raw.interpretation.recommendations) ||
      !raw.interpretation.recommendations.every((item) => typeof item === "string")
    ) {
      errors.push("interpretation.recommendations must be an array of strings.");
    }
    if (
      !Array.isArray(raw.interpretation.limitations) ||
      !raw.interpretation.limitations.every((item) => typeof item === "string")
    ) {
      errors.push("interpretation.limitations must be an array of strings.");
    }
  }

  // Deep paired mathematical & regional completeness invariants
  if (errors.length === 0) {
    const candidate = raw as unknown as CompareResponse;
    const rawA = candidate.design_a.vertex_activations;
    const rawB = candidate.design_b.vertex_activations;
    const dispA = candidate.design_a.display_activations;
    const dispB = candidate.design_b.display_activations;
    const vDeltas = candidate.difference.signed_vertex_deltas;

    // 1. Joint min/max parameter & display consistency
    let observedMin = Number.POSITIVE_INFINITY;
    let observedMax = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < rawA.length; i += 1) {
      if (rawA[i] < observedMin) observedMin = rawA[i];
      if (rawA[i] > observedMax) observedMax = rawA[i];
      if (rawB[i] < observedMin) observedMin = rawB[i];
      if (rawB[i] > observedMax) observedMax = rawB[i];
    }
    const { min: normMin, max: normMax } = candidate.normalization.parameters;
    const paramTol = Math.max(1e-4, 1e-4 * Math.max(1, Math.abs(observedMin), Math.abs(observedMax)));
    if (!approxEqual(normMin, observedMin, paramTol) || !approxEqual(normMax, observedMax, paramTol)) {
      errors.push(
        `normalization.parameters [${normMin}, ${normMax}] do not match paired raw extrema [${observedMin}, ${observedMax}].`,
      );
    } else {
      const span = normMax - normMin;
      for (let i = 0; i < rawA.length; i += 1) {
        const expectedDispA = span === 0 ? 0 : Math.min(1, Math.max(0, (rawA[i] - normMin) / span));
        const expectedDispB = span === 0 ? 0 : Math.min(1, Math.max(0, (rawB[i] - normMin) / span));
        if (!approxEqual(dispA[i], expectedDispA)) {
          errors.push(
            `design_a.display_activations[${i}] (${dispA[i]}) disagrees with joint_minmax (${expectedDispA.toFixed(6)}).`,
          );
          break;
        }
        if (!approxEqual(dispB[i], expectedDispB)) {
          errors.push(
            `design_b.display_activations[${i}] (${dispB[i]}) disagrees with joint_minmax (${expectedDispB.toFixed(6)}).`,
          );
          break;
        }
        if (!approxEqual(vDeltas[i], dispA[i] - dispB[i])) {
          errors.push(
            `difference.signed_vertex_deltas[${i}] (${vDeltas[i]}) disagrees with normalized A - B (${(dispA[i] - dispB[i]).toFixed(6)}).`,
          );
          break;
        }
      }
    }

    // 2. Regional set completeness & signed_region_deltas consistency
    const regionMapA = parsedA.regionMap;
    const regionMapB = parsedB.regionMap;
    const regionDeltas = candidate.difference.signed_region_deltas;
    const deltaKeys = Object.keys(regionDeltas);

    if (regionMapA.size !== regionMapB.size || regionMapA.size !== deltaKeys.length) {
      errors.push(
        `Regional set mismatch: design_a has ${regionMapA.size}, design_b has ${regionMapB.size}, signed_region_deltas has ${deltaKeys.length}.`,
      );
    }

    if (expectedRegionIds !== null) {
      for (const reqId of expectedRegionIds) {
        if (!regionMapA.has(reqId) || !regionMapB.has(reqId) || !(reqId in regionDeltas)) {
          errors.push(`Incomplete regional set: missing required cortical key "${reqId}".`);
          break;
        }
      }
    }

    if (errors.length === 0) {
      for (const [id, regA] of regionMapA.entries()) {
        const regB = regionMapB.get(id);
        if (!regB) {
          errors.push(`design_b.regions is missing "${id}".`);
          break;
        }
        if (!(id in regionDeltas)) {
          errors.push(`difference.signed_region_deltas is missing "${id}".`);
          break;
        }
        const expectedDelta = regA.mean - regB.mean;
        if (!approxEqual(regionDeltas[id], expectedDelta)) {
          errors.push(
            `difference.signed_region_deltas["${id}"] (${regionDeltas[id]}) disagrees with A - B (${expectedDelta.toFixed(6)}).`,
          );
          break;
        }
      }
    }

    // 3. Composite delta A - B consistency
    for (const sig of SIGNAL_KEYS) {
      const expectedCompDelta =
        candidate.design_a.composite_signals[sig] -
        candidate.design_b.composite_signals[sig];
      if (!approxEqual(candidate.difference.composite_deltas[sig], expectedCompDelta)) {
        errors.push(
          `difference.composite_deltas.${sig} (${candidate.difference.composite_deltas[sig]}) disagrees with A - B (${expectedCompDelta.toFixed(6)}).`,
        );
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: raw as unknown as CompareResponse };
}
