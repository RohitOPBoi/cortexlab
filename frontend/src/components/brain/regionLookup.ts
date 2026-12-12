import type {
  CompareResponse,
  ParsedBrainMesh,
  RegionInspection,
  RegionMeta,
  ViewMode,
} from "./types";

export interface RegionLookupTables {
  meanAById: Map<string, number>;
  meanBById: Map<string, number>;
  deltaById: Map<string, number>;
}

export function buildRegionLookupTables(
  comparison: CompareResponse,
): RegionLookupTables {
  const meanAById = new Map<string, number>();
  const meanBById = new Map<string, number>();
  const deltaById = new Map<string, number>();

  for (const r of comparison.design_a?.regions ?? []) {
    if (Number.isFinite(r.mean)) {
      meanAById.set(r.id, r.mean);
    }
  }
  for (const r of comparison.design_b?.regions ?? []) {
    if (Number.isFinite(r.mean)) {
      meanBById.set(r.id, r.mean);
    }
  }
  const deltas = comparison.difference?.signed_region_deltas ?? {};
  for (const [id, val] of Object.entries(deltas)) {
    if (Number.isFinite(val)) {
      deltaById.set(id, val);
    }
  }

  return { meanAById, meanBById, deltaById };
}

export function inspectRegion(
  regionId: string,
  mesh: ParsedBrainMesh,
  tables: RegionLookupTables,
  mode: ViewMode,
): RegionInspection | null {
  const meta = mesh.regionMeta.get(regionId);
  if (!meta) return null;

  const meanA = tables.meanAById.get(regionId) ?? null;
  const meanB = tables.meanBById.get(regionId) ?? null;
  const signedDelta = tables.deltaById.get(regionId) ?? null;

  let activeValue: number | null = null;
  if (mode === "A") activeValue = meanA;
  else if (mode === "B") activeValue = meanB;
  else activeValue = signedDelta;

  return {
    meta,
    meanA,
    meanB,
    signedDelta,
    activeValue,
  };
}

export function listRankedRegions(
  mesh: ParsedBrainMesh,
  tables: RegionLookupTables,
  hemisphereFilter: "both" | "L" | "R",
  sortBy: "magnitude" | "name",
  query: string,
): RegionInspection[] {
  const needle = query.trim().toLowerCase();
  const items: RegionInspection[] = [];

  for (const meta of mesh.regionsOrdered) {
    if (hemisphereFilter !== "both" && meta.hemisphere !== hemisphereFilter) {
      continue;
    }
    if (needle.length > 0) {
      const matchName = meta.displayName.toLowerCase().includes(needle);
      const matchId = meta.id.toLowerCase().includes(needle);
      if (!matchName && !matchId) continue;
    }
    const meanA = tables.meanAById.get(meta.id) ?? null;
    const meanB = tables.meanBById.get(meta.id) ?? null;
    const signedDelta = tables.deltaById.get(meta.id) ?? null;

    items.push({
      meta,
      meanA,
      meanB,
      signedDelta,
      activeValue: signedDelta,
    });
  }

  items.sort((a, b) => {
    if (sortBy === "magnitude") {
      const da = Math.abs(a.signedDelta ?? 0);
      const db = Math.abs(b.signedDelta ?? 0);
      if (db !== da) return db - da;
    }
    return a.meta.displayName.localeCompare(b.meta.displayName);
  });

  return items;
}

export function formatMetricValue(
  value: number | null,
  signed = false,
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const fixed = value.toFixed(3);
  if (signed && value > 0) return `+${fixed}`;
  return fixed;
}

export function getTopRegionsFromComparison(
  comparison: CompareResponse,
  limit = 6,
): { id: string; delta: number }[] {
  const entries = Object.entries(
    comparison.difference?.signed_region_deltas ?? {},
  )
    .filter(([, val]) => Number.isFinite(val))
    .map(([id, delta]) => ({ id, delta }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  return entries.slice(0, limit);
}

export function computeFocusCameraForRegion(
  meta: RegionMeta,
  distance = 4.35,
): { position: [number, number, number]; target: [number, number, number] } {
  const [cx, cy, cz] = meta.centroid;
  // Bias slightly upward and laterally outward so cortical parcels frame cleanly
  const lateralBias = Math.abs(cx) < 0.35 ? (meta.hemisphere === "L" ? -0.55 : 0.55) : cx;
  const dx = lateralBias;
  const dy = cy + 0.32;
  const dz = cz;
  const len = Math.hypot(dx, dy, dz) || 1;
  return {
    position: [
      (dx / len) * distance,
      (dy / len) * distance,
      (dz / len) * distance,
    ],
    target: [cx * 0.25, cy * 0.25, cz * 0.25],
  };
}
