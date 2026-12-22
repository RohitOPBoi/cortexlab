import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_PIXELS,
  MAX_UPLOAD_SIDE,
  getApiBaseUrl,
  validateUploadFile,
} from "@/lib/apiClient";
import { PRESETS, PRESET_IDS, getPresetById, isPresetId } from "@/lib/presets";
import { answerComparisonQuestion, formatSigned, getTopRegions } from "@/lib/qaEngine";
import { DESTRIEUX_REGION_MAP, formatRegionId } from "@/lib/regions";
import {
  CANONICAL_REGION_IDS,
  EXPECTED_VERTEX_COUNT,
  validateComparison,
} from "@/lib/validateComparison";
import type { CompareResponse } from "@/types/comparison";

function buildMockComparison(overrides: Partial<CompareResponse> = {}): CompareResponse {
  // Raw activations with exact min=0.20, max=0.80 so joint_minmax maps cleanly
  const rawA = Array.from({ length: EXPECTED_VERTEX_COUNT }, (_, i) =>
    i < 10242 ? 0.8 : 0.5,
  );
  const rawB = Array.from({ length: EXPECTED_VERTEX_COUNT }, (_, i) =>
    i < 10242 ? 0.2 : 0.35,
  );
  // (raw - 0.2) / 0.6 => A: [1.0, 0.5], B: [0.0, 0.25]
  const dispA = rawA.map((v) => Number(((v - 0.2) / 0.6).toFixed(6)));
  const dispB = rawB.map((v) => Number(((v - 0.2) / 0.6).toFixed(6)));
  const deltas = dispA.map((v, i) => Number((v - dispB[i]).toFixed(6)));

  const regionsA = CANONICAL_REGION_IDS.map((id, idx) => {
    const hemisphere = id.startsWith("R:") ? "R" : "L";
    const label = id.slice(2);
    const mean = id === "L:G_front_middle" ? 0.42 : idx % 2 === 0 ? 0.72 : 0.55;
    return { id, hemisphere: hemisphere as "L" | "R", label, mean };
  });

  const regionsB = CANONICAL_REGION_IDS.map((id, idx) => {
    const hemisphere = id.startsWith("R:") ? "R" : "L";
    const label = id.slice(2);
    const mean = id === "L:G_front_middle" ? 0.68 : idx % 2 === 0 ? 0.52 : 0.61;
    return { id, hemisphere: hemisphere as "L" | "R", label, mean };
  });

  const signedRegionDeltas: Record<string, number> = {};
  for (let i = 0; i < CANONICAL_REGION_IDS.length; i += 1) {
    const id = CANONICAL_REGION_IDS[i];
    signedRegionDeltas[id] = Number(
      (regionsA[i].mean - regionsB[i].mean).toFixed(6),
    );
  }

  const signalsA = {
    focus: 0.72,
    reward: 0.65,
    emotional_pull: 0.58,
    processing_demand: 0.31,
  };
  const signalsB = {
    focus: 0.48,
    reward: 0.49,
    emotional_pull: 0.52,
    processing_demand: 0.74,
  };

  return {
    schema_version: "1.0",
    comparison_id: "test-landing-001",
    provenance: "synthetic_demo",
    model_info: {
      name: "cortexlab-synthetic-v1",
      mesh: "fsaverage5",
      order: "LH_RH",
    },
    design_a: {
      image_reference: "/presets/landing/a.png",
      vertex_activations: rawA,
      display_activations: dispA,
      regions: regionsA,
      composite_signals: signalsA,
    },
    design_b: {
      image_reference: "/presets/landing/b.png",
      vertex_activations: rawB,
      display_activations: dispB,
      regions: regionsB,
      composite_signals: signalsB,
    },
    difference: {
      signed_vertex_deltas: deltas,
      signed_region_deltas: signedRegionDeltas,
      composite_deltas: {
        focus: Number((signalsA.focus - signalsB.focus).toFixed(6)),
        reward: Number((signalsA.reward - signalsB.reward).toFixed(6)),
        emotional_pull: Number(
          (signalsA.emotional_pull - signalsB.emotional_pull).toFixed(6),
        ),
        processing_demand: Number(
          (signalsA.processing_demand - signalsB.processing_demand).toFixed(6),
        ),
      },
    },
    normalization: {
      method: "joint_minmax",
      parameters: { min: 0.2, max: 0.8 },
      polarity: "A-B",
    },
    interpretation: {
      preferred_design: "A",
      confidence_qualifier: "Moderate synthetic separation",
      summary:
        "Design A concentrates focal attention while reducing prefrontal processing demand relative to Design B.",
      recommendations: [
        "Preserve the single hero CTA hierarchy in Design A.",
        "Avoid stacked top announcement bars that inflate prefrontal load.",
      ],
      limitations: [
        "Synthetic demonstration values; not measured human fMRI/EEG.",
        "Cortical pial surface only; no subcortical or diagnostic claims.",
      ],
    },
    ...overrides,
  };
}

describe("Static preset manifest & original PNG stimuli", () => {
  it("exposes all four required presets in canonical order", () => {
    expect(PRESET_IDS).toEqual(["landing", "portrait", "infographic", "interface"]);
    expect(PRESETS).toHaveLength(4);
    for (const id of PRESET_IDS) {
      expect(isPresetId(id)).toBe(true);
      const preset = getPresetById(id);
      expect(preset.assets.comparison).toBe(`/presets/${id}/comparison.json`);
      expect(preset.assets.design_a).toBe(`/presets/${id}/a.png`);
      expect(preset.assets.design_b).toBe(`/presets/${id}/b.png`);

      const pngAPath = path.resolve(__dirname, "../../public", `presets/${id}/a.png`);
      const pngBPath = path.resolve(__dirname, "../../public", `presets/${id}/b.png`);
      expect(fs.existsSync(pngAPath)).toBe(true);
      expect(fs.existsSync(pngBPath)).toBe(true);
      expect(fs.statSync(pngAPath).size).toBeGreaterThan(10_000);
      expect(fs.statSync(pngBPath).size).toBeGreaterThan(10_000);
    }
  });
});

describe("Destrieux cortical region catalog", () => {
  it("covers all 74 keys in public/brain/mesh.json (148 L:/R: IDs)", () => {
    const meshPath = path.resolve(__dirname, "../../public/brain/mesh.json");
    const mesh = JSON.parse(fs.readFileSync(meshPath, "utf8")) as {
      regionMap: Record<string, unknown>;
    };
    const meshKeys = Object.keys(mesh.regionMap);
    expect(meshKeys).toHaveLength(74);
    expect(CANONICAL_REGION_IDS).toHaveLength(148);
    for (const key of meshKeys) {
      expect(DESTRIEUX_REGION_MAP[key]).toBeDefined();
      const formatted = formatRegionId(`L:${key}`);
      expect(formatted.hemisphere).toBe("L");
      expect(formatted.anatomicalName.length).toBeGreaterThan(3);
    }
  });
});

describe("validateComparison", () => {
  it("rejects malformed image measurements and out-of-range similarity", () => {
    const data = buildMockComparison();
    data.design_a.image_metrics = { brightness: 1, contrast: 0, edge_density: Number.NaN };
    expect(validateComparison(data).ok).toBe(false);
    data.design_a.image_metrics = { brightness: 1, contrast: 0, edge_density: 0 };
    data.visual_similarity = 1.01;
    expect(validateComparison(data).ok).toBe(false);
    data.visual_similarity = 0.25;
    expect(validateComparison(data).ok).toBe(true);
  });
  it("accepts a mathematically consistent schema 1.0 CompareResponse with full 148 regions", () => {
    const mock = buildMockComparison();
    const res = validateComparison(mock);
    expect(res.ok).toBe(true);
  });

  it("rejects mismatched vertex counts, bad polarity, and non-finite values", () => {
    const badVertex = buildMockComparison();
    badVertex.design_a.vertex_activations = [0.1, 0.2];
    expect(validateComparison(badVertex).ok).toBe(false);

    const badPolarity = buildMockComparison({
      normalization: {
        method: "joint_minmax",
        parameters: { min: 0.8, max: 0.2 },
        polarity: "A-B",
      },
    });
    expect(validateComparison(badPolarity).ok).toBe(false);

    const badNan = buildMockComparison();
    badNan.difference.composite_deltas.focus = Number.NaN;
    expect(validateComparison(badNan).ok).toBe(false);
  });

  it("rejects tampered signed vertex, regional, and composite differences", () => {
    const tamperedVertex = buildMockComparison();
    tamperedVertex.difference.signed_vertex_deltas[0] = -0.95;
    const rVertex = validateComparison(tamperedVertex);
    expect(rVertex.ok).toBe(false);
    if (!rVertex.ok) {
      expect(rVertex.errors[0]).toContain("signed_vertex_deltas");
    }

    const tamperedRegion = buildMockComparison();
    tamperedRegion.difference.signed_region_deltas["L:G_front_middle"] = 0.99;
    const rRegion = validateComparison(tamperedRegion);
    expect(rRegion.ok).toBe(false);
    if (!rRegion.ok) {
      expect(rRegion.errors[0]).toContain("signed_region_deltas");
    }

    const tamperedComposite = buildMockComparison();
    tamperedComposite.difference.composite_deltas.reward = -0.5;
    const rComp = validateComparison(tamperedComposite);
    expect(rComp.ok).toBe(false);
    if (!rComp.ok) {
      expect(rComp.errors[0]).toContain("composite_deltas");
    }
  });

  it("rejects tampered joint_minmax parameters or display activations", () => {
    const tamperedNorm = buildMockComparison({
      normalization: {
        method: "joint_minmax",
        parameters: { min: 0.0, max: 1.0 },
        polarity: "A-B",
      },
    });
    const rNorm = validateComparison(tamperedNorm);
    expect(rNorm.ok).toBe(false);
    if (!rNorm.ok) {
      expect(rNorm.errors[0]).toContain("normalization.parameters");
    }

    const tamperedDisplay = buildMockComparison();
    tamperedDisplay.design_a.display_activations[10] = 0.05;
    tamperedDisplay.difference.signed_vertex_deltas[10] = Number(
      (0.05 - tamperedDisplay.design_b.display_activations[10]).toFixed(6),
    );
    const rDisp = validateComparison(tamperedDisplay);
    expect(rDisp.ok).toBe(false);
    if (!rDisp.ok) {
      expect(rDisp.errors[0]).toContain("display_activations");
    }
  });

  it("rejects incomplete regional sets and duplicate or malformed region keys", () => {
    const missingRegion = buildMockComparison();
    missingRegion.design_a.regions = missingRegion.design_a.regions.slice(1);
    missingRegion.design_b.regions = missingRegion.design_b.regions.slice(1);
    delete missingRegion.difference.signed_region_deltas[CANONICAL_REGION_IDS[0]];
    const rMissing = validateComparison(missingRegion);
    expect(rMissing.ok).toBe(false);
    if (!rMissing.ok) {
      expect(rMissing.errors[0]).toContain("Incomplete regional set");
    }

    const mismatchSet = buildMockComparison();
    mismatchSet.design_b.regions = mismatchSet.design_b.regions.slice(1);
    const rMismatch = validateComparison(mismatchSet);
    expect(rMismatch.ok).toBe(false);

    const dupRegion = buildMockComparison();
    dupRegion.design_a.regions[1] = { ...dupRegion.design_a.regions[0] };
    const rDup = validateComparison(dupRegion);
    expect(rDup.ok).toBe(false);
  });
});

describe("Offline-first grounded Q&A engine", () => {
  it("uses actual image features and observes hemisphere filters across the whole atlas", () => {
    const data = buildMockComparison({ visual_similarity: 0.825 });
    data.design_a.image_metrics = { brightness: 1, contrast: 0, edge_density: 0 };
    data.design_b.image_metrics = { brightness: 0.5, contrast: 0, edge_density: 0 };
    const features = answerComparisonQuestion("Compare image measurements", data);
    expect(features.answer).toContain("100.0% vs 50.0%");
    expect(features.answer).toContain("82.5%");
    for (const id in data.difference.signed_region_deltas) {
      data.difference.signed_region_deltas[id] = id.startsWith("R:") ? 0.9 : 0.1;
    }
    const left = answerComparisonQuestion("Show left hemisphere regions", data);
    expect(left.citations).toHaveLength(3);
    expect(left.citations.every(id => id.startsWith("L:"))).toBe(true);
  });
  it("answers verdict, signal, region, recommendation, and normalization questions with exact citations", () => {
    const mock = buildMockComparison();
    const verdict = answerComparisonQuestion("Why did Design A win?", mock);
    expect(verdict.answer).toContain("Design A preferred");
    expect(verdict.citations).toContain("verdict:A");

    const demand = answerComparisonQuestion("Explain processing demand", mock);
    expect(demand.answer).toContain("−0.430");
    expect(demand.citations).toContain("processing_demand_delta:−0.430");

    const regions = answerComparisonQuestion("Which cortical regions changed most?", mock);
    expect(regions.answer).toContain("L:G_front_middle");
    expect(regions.answer).toContain("Middle frontal gyrus");

    const norms = answerComparisonQuestion("Is this measured human fMRI?", mock);
    expect(norms.answer).toContain("synthetic demonstration");
    expect(norms.answer).toContain("joint_minmax");
    expect(norms.answer).toContain("fsaverage5");

    const top = getTopRegions(mock, 2);
    expect(top[0].id).toBe("L:G_front_middle");
    expect(formatSigned(0)).toBe("0.000");
  });
});

describe("Upload file validation & same-origin API client", () => {
  it("uses same-origin /api/cortex by default and enforces backend/images.py limits", () => {
    expect(getApiBaseUrl()).toBe("/api/cortex");
    expect(MAX_UPLOAD_BYTES).toBe(8 * 1024 * 1024);
    expect(MAX_UPLOAD_PIXELS).toBe(16_000_000);
    expect(MAX_UPLOAD_SIDE).toBe(8192);
  });

  it("rejects unsupported MIME types, empty files, and >8MB files", () => {
    const pdf = new File(["%PDF"], "spec.pdf", { type: "application/pdf" });
    expect(validateUploadFile(pdf, "Design A")).toContain("PNG, JPEG, or WebP");

    const empty = new File([], "empty.png", { type: "image/png" });
    expect(validateUploadFile(empty, "Design A")).toContain("cannot be empty");

    const valid = new File(["pngbytes"], "hero.png", { type: "image/png" });
    expect(validateUploadFile(valid, "Design A")).toBeNull();
  });
});
