import type { CompareResponse, ViewMode } from "./types";

type ColorStop = readonly [position: number, r: number, g: number, b: number];

/**
 * Sequential [0, 1] cortical activation ramp in sRGB (0..255).
 * Low baseline stays readable cool-slate so sulcal geometry remains legible.
 */
export const SEQUENTIAL_STOPS: readonly ColorStop[] = [
  [0.0, 54, 63, 80],
  [0.25, 44, 93, 143],
  [0.5, 31, 157, 151],
  [0.75, 232, 150, 36],
  [1.0, 253, 230, 138],
];

/**
 * Diverging [-1, +1] difference ramp (normalized A - B) in sRGB (0..255).
 * Coral (B > A) <-> neutral stone (0) <-> teal (A > B).
 */
export const DIVERGING_STOPS: readonly ColorStop[] = [
  [-1.0, 248, 133, 106],
  [-0.5, 208, 130, 114],
  [0.0, 157, 152, 145],
  [0.5, 101, 182, 173],
  [1.0, 59, 210, 194],
];

const UNMAPPED_SRGB: readonly [number, number, number] = [42, 48, 60];
const HIGHLIGHT_SRGB: readonly [number, number, number] = [248, 250, 252];

export function srgbByteToLinear(byte: number): number {
  const c = Math.max(0, Math.min(1, byte / 255));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const UNMAPPED_LINEAR: readonly [number, number, number] = [
  srgbByteToLinear(UNMAPPED_SRGB[0]),
  srgbByteToLinear(UNMAPPED_SRGB[1]),
  srgbByteToLinear(UNMAPPED_SRGB[2]),
];

export const HIGHLIGHT_LINEAR: readonly [number, number, number] = [
  srgbByteToLinear(HIGHLIGHT_SRGB[0]),
  srgbByteToLinear(HIGHLIGHT_SRGB[1]),
  srgbByteToLinear(HIGHLIGHT_SRGB[2]),
];

function sampleStopsSrgb(
  stops: readonly ColorStop[],
  value: number,
  minVal: number,
  maxVal: number,
): [number, number, number] {
  const clamped = Number.isFinite(value)
    ? Math.max(minVal, Math.min(maxVal, value))
    : 0;

  if (clamped <= stops[0][0]) {
    return [stops[0][1] / 255, stops[0][2] / 255, stops[0][3] / 255];
  }
  const last = stops[stops.length - 1];
  if (clamped >= last[0]) {
    return [last[1] / 255, last[2] / 255, last[3] / 255];
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a[0] && clamped <= b[0]) {
      const span = b[0] - a[0];
      const t = span > 0 ? (clamped - a[0]) / span : 0;
      const r = (a[1] + (b[1] - a[1]) * t) / 255;
      const g = (a[2] + (b[2] - a[2]) * t) / 255;
      const bl = (a[3] + (b[3] - a[3]) * t) / 255;
      return [r, g, bl];
    }
  }
  return [last[1] / 255, last[2] / 255, last[3] / 255];
}

export function evaluateSequentialSrgb(t: number): [number, number, number] {
  return sampleStopsSrgb(SEQUENTIAL_STOPS, t, 0, 1);
}

export function evaluateDivergingSrgb(delta: number): [number, number, number] {
  return sampleStopsSrgb(DIVERGING_STOPS, delta, -1, 1);
}

function srgbUnitToLinear(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.04045
    ? clamped / 12.92
    : Math.pow((clamped + 0.055) / 1.055, 2.4);
}

export function buildSequentialCssGradient(): string {
  const entries = SEQUENTIAL_STOPS.map(
    ([pos, r, g, b]) => `rgb(${r}, ${g}, ${b}) ${Math.round(pos * 100)}%`,
  );
  return `linear-gradient(90deg, ${entries.join(", ")})`;
}

export function buildDivergingCssGradient(): string {
  const entries = DIVERGING_STOPS.map(
    ([pos, r, g, b]) =>
      `rgb(${r}, ${g}, ${b}) ${Math.round(((pos + 1) / 2) * 100)}%`,
  );
  return `linear-gradient(90deg, ${entries.join(", ")})`;
}

function normalizeArrayWithBounds(
  raw: number[],
  min: number,
  max: number,
  expectedLength: number,
): Float32Array {
  const out = new Float32Array(expectedLength);
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) {
    return out; // Constant pairs map to zero.
  }
  const count = Math.min(raw.length, expectedLength);
  for (let i = 0; i < count; i++) {
    const v = raw[i];
    if (Number.isFinite(v)) {
      out[i] = Math.max(0, Math.min(1, (v - min) / span));
    }
  }
  return out;
}

export function resolveVertexValues(
  comparison: CompareResponse,
  mode: ViewMode,
  expectedLength: number,
): Float32Array {
  const out = new Float32Array(expectedLength);
  const { min, max } = comparison.normalization.parameters;

  if (mode === "A" || mode === "B") {
    const design = mode === "A" ? comparison.design_a : comparison.design_b;
    if (design.display_activations && design.display_activations.length > 0) {
      const count = Math.min(design.display_activations.length, expectedLength);
      for (let i = 0; i < count; i++) {
        const v = design.display_activations[i];
        out[i] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
      }
      return out;
    }
    return normalizeArrayWithBounds(
      design.vertex_activations ?? [],
      min,
      max,
      expectedLength,
    );
  }

  const deltas = comparison.difference?.signed_vertex_deltas;
  if (deltas && deltas.length > 0) {
    const count = Math.min(deltas.length, expectedLength);
    for (let i = 0; i < count; i++) {
      const v = deltas[i];
      out[i] = Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
    }
    return out;
  }

  const normA = resolveVertexValues(comparison, "A", expectedLength);
  const normB = resolveVertexValues(comparison, "B", expectedLength);
  for (let i = 0; i < expectedLength; i++) {
    out[i] = Math.max(-1, Math.min(1, normA[i] - normB[i]));
  }
  return out;
}

export interface ColorBufferOptions {
  target: Float32Array;
  values: Float32Array;
  sulcalShade: Float32Array;
  vertexOffset: number;
  vertexCount: number;
  mode: ViewMode | "anatomy";
  vertexToRegion: (string | null)[];
  hoveredRegionId: string | null;
  selectedRegionId: string | null;
}

export function applyHighlightToVertex(
  target: Float32Array,
  base: Float32Array,
  localIdx: number,
  regionId: string | null,
  hoveredRegionId: string | null,
  selectedRegionId: string | null,
): void {
  const outIdx = localIdx * 3;
  let lr = base[outIdx];
  let lg = base[outIdx + 1];
  let lb = base[outIdx + 2];

  const hasSelection = selectedRegionId !== null;
  const isSelected = hasSelection && regionId === selectedRegionId;
  const isHovered = hoveredRegionId !== null && regionId === hoveredRegionId;

  if (hasSelection && !isSelected) {
    const dimFactor = isHovered ? 0.82 : 0.54;
    lr *= dimFactor;
    lg *= dimFactor;
    lb *= dimFactor;
  }

  if (isSelected || isHovered) {
    const boost = isSelected && isHovered ? 0.24 : isSelected ? 0.14 : 0.22;
    lr = lr + (HIGHLIGHT_LINEAR[0] - lr) * boost;
    lg = lg + (HIGHLIGHT_LINEAR[1] - lg) * boost;
    lb = lb + (HIGHLIGHT_LINEAR[2] - lb) * boost;
  }

  target[outIdx] = lr;
  target[outIdx + 1] = lg;
  target[outIdx + 2] = lb;
}

export function applyHighlightBuffer(
  target: Float32Array,
  base: Float32Array,
  vertexOffset: number,
  vertexCount: number,
  vertexToRegion: (string | null)[],
  hoveredRegionId: string | null,
  selectedRegionId: string | null,
): void {
  if (hoveredRegionId === null && selectedRegionId === null) {
    target.set(base);
    return;
  }
  for (let i = 0; i < vertexCount; i++) {
    applyHighlightToVertex(
      target,
      base,
      i,
      vertexToRegion[vertexOffset + i] ?? null,
      hoveredRegionId,
      selectedRegionId,
    );
  }
}

export function fillHemisphereColorBuffer({
  target,
  values,
  sulcalShade,
  vertexOffset,
  vertexCount,
  mode,
  vertexToRegion,
  hoveredRegionId,
  selectedRegionId,
}: ColorBufferOptions): void {
  const hasSelection = selectedRegionId !== null;

  for (let i = 0; i < vertexCount; i++) {
    const globalIdx = vertexOffset + i;
    const regionId = vertexToRegion[globalIdx] ?? null;
    const shade = sulcalShade[i] ?? 1.0;

    let lr: number;
    let lg: number;
    let lb: number;

    if (mode === "anatomy") {
      lr = 0.56 * shade;
      lg = 0.48 * shade;
      lb = 0.42 * shade;
    } else if (regionId === null) {
      lr = UNMAPPED_LINEAR[0] * shade;
      lg = UNMAPPED_LINEAR[1] * shade;
      lb = UNMAPPED_LINEAR[2] * shade;
    } else {
      const val = values[globalIdx] ?? 0;
      const [sr, sg, sb] =
        mode === "diff"
          ? evaluateDivergingSrgb(val)
          : evaluateSequentialSrgb(val);
      lr = srgbUnitToLinear(sr) * shade;
      lg = srgbUnitToLinear(sg) * shade;
      lb = srgbUnitToLinear(sb) * shade;
    }

    const isSelected = hasSelection && regionId === selectedRegionId;
    const isHovered = hoveredRegionId !== null && regionId === hoveredRegionId;

    if (hasSelection && !isSelected) {
      const dimFactor = isHovered ? 0.82 : 0.54;
      lr *= dimFactor;
      lg *= dimFactor;
      lb *= dimFactor;
    }

    if (isSelected || isHovered) {
      const boost = isSelected && isHovered ? 0.24 : isSelected ? 0.14 : 0.22;
      lr = lr + (HIGHLIGHT_LINEAR[0] - lr) * boost;
      lg = lg + (HIGHLIGHT_LINEAR[1] - lg) * boost;
      lb = lb + (HIGHLIGHT_LINEAR[2] - lb) * boost;
    }

    const outIdx = i * 3;
    target[outIdx] = lr;
    target[outIdx + 1] = lg;
    target[outIdx + 2] = lb;
  }
}
