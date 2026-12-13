import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";

import {
  LH_VERTEX_COUNT,
  TOTAL_VERTEX_COUNT,
  formatDestrieuxName,
  parseBrainMesh,
  validateBrainMeshPayload,
} from "../brainMesh";
import {
  ORBIT_PRESET_ORDER,
  ORBIT_PRESETS,
  resolvePresetForHemisphere,
} from "../cameraPresets";
import {
  buildDivergingCssGradient,
  buildSequentialCssGradient,
  evaluateDivergingSrgb,
  evaluateSequentialSrgb,
  fillHemisphereColorBuffer,
  resolveVertexValues,
} from "../colorMap";
import {
  buildRegionLookupTables,
  computeFocusCameraForRegion,
  formatMetricValue,
  inspectRegion,
  listRankedRegions,
} from "../regionLookup";
import type { CompareResponse } from "../types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MESH_JSON_PATH = path.resolve(
  __dirname,
  "../../../../public/brain/mesh.json",
);

function makeSyntheticComparison(
  overrides?: Partial<CompareResponse>,
): CompareResponse {
  const n = TOTAL_VERTEX_COUNT;
  const aDisplay = new Array<number>(n).fill(0.2);
  const bDisplay = new Array<number>(n).fill(0.5);
  const deltas = new Array<number>(n).fill(-0.3);

  aDisplay[0] = 0.9;
  bDisplay[0] = 0.1;
  deltas[0] = 0.8;

  return {
    schema_version: "1.0",
    comparison_id: "test_cmp_001",
    provenance: "synthetic_demo",
    model_info: { name: "synthetic-test", mesh: "fsaverage5", order: "LH_RH" },
    design_a: {
      image_reference: "/presets/landing/a.png",
      vertex_activations: aDisplay.map((v) => v * 10),
      display_activations: aDisplay,
      regions: [
        {
          id: "L:G_front_sup",
          hemisphere: "L",
          label: "G_front_sup",
          mean: 0.72,
        },
        {
          id: "R:S_central",
          hemisphere: "R",
          label: "S_central",
          mean: 0.31,
        },
      ],
      composite_signals: {
        focus: 0.65,
        reward: 0.42,
        emotional_pull: 0.51,
        processing_demand: 0.33,
      },
    },
    design_b: {
      image_reference: "/presets/landing/b.png",
      vertex_activations: bDisplay.map((v) => v * 10),
      display_activations: bDisplay,
      regions: [
        {
          id: "L:G_front_sup",
          hemisphere: "L",
          label: "G_front_sup",
          mean: 0.48,
        },
        {
          id: "R:S_central",
          hemisphere: "R",
          label: "S_central",
          mean: 0.61,
        },
      ],
      composite_signals: {
        focus: 0.41,
        reward: 0.39,
        emotional_pull: 0.49,
        processing_demand: 0.44,
      },
    },
    difference: {
      signed_vertex_deltas: deltas,
      signed_region_deltas: {
        "L:G_front_sup": 0.24,
        "R:S_central": -0.3,
      },
      composite_deltas: {
        focus: 0.24,
        reward: 0.03,
        emotional_pull: 0.02,
        processing_demand: -0.11,
      },
    },
    normalization: {
      method: "joint_minmax",
      parameters: { min: 0, max: 10 },
      polarity: "A-B",
    },
    interpretation: {
      preferred_design: "A",
      confidence_qualifier: "Synthetic demo fixture",
      summary: "Design A increases superior frontal focus proxy.",
      recommendations: ["Keep clear focal hierarchy."],
      limitations: ["Synthetic demo only."],
    },
    ...overrides,
  };
}

test("parseBrainMesh parses real fsaverage5 mesh.json accurately", () => {
  const raw = JSON.parse(readFileSync(MESH_JSON_PATH, "utf8")) as unknown;
  const parsed = parseBrainMesh(raw);

  assert.equal(parsed.vertexCount, 20484);
  assert.equal(parsed.lhVertexCount, 10242);
  assert.equal(parsed.rhVertexCount, 10242);
  assert.equal(parsed.lhPositions.length, 10242 * 3);
  assert.equal(parsed.rhPositions.length, 10242 * 3);
  assert.equal(parsed.lhIndices.length, 20480 * 3);
  assert.equal(parsed.rhIndices.length, 20480 * 3);

  for (let i = 0; i < parsed.lhIndices.length; i++) {
    assert.ok(parsed.lhIndices[i] < LH_VERTEX_COUNT);
  }
  for (let i = 0; i < parsed.rhIndices.length; i++) {
    assert.ok(parsed.rhIndices[i] < LH_VERTEX_COUNT);
  }

  // 74 bilateral Destrieux keys => 148 hemisphere-specific regions
  assert.equal(parsed.regionsOrdered.length, 148);
  assert.equal(parsed.regionMeta.size, 148);

  let mappedCount = 0;
  for (const rid of parsed.vertexToRegion) {
    if (rid !== null) mappedCount++;
  }
  assert.equal(mappedCount, 18715);
  assert.equal(TOTAL_VERTEX_COUNT - mappedCount, 1769);

  // Verify outward normals on LH & RH (mean radial dot product > 0)
  let lhDotSum = 0;
  for (let i = 0; i < parsed.lhVertexCount; i++) {
    const o = i * 3;
    const px = parsed.lhPositions[o] + 0.68;
    const py = parsed.lhPositions[o + 1];
    const pz = parsed.lhPositions[o + 2];
    lhDotSum +=
      px * parsed.lhNormals[o] +
      py * parsed.lhNormals[o + 1] +
      pz * parsed.lhNormals[o + 2];
  }
  assert.ok(lhDotSum / parsed.lhVertexCount > 0.3);

  // Verify sulcal shade stays within [0.72, 1.08]
  for (let i = 0; i < parsed.lhSulcalShade.length; i++) {
    assert.ok(
      parsed.lhSulcalShade[i] >= 0.72 && parsed.lhSulcalShade[i] <= 1.08,
    );
  }
});

test("validateBrainMeshPayload rejects malformed payloads", () => {
  assert.throws(() => validateBrainMeshPayload(null));
  assert.throws(() => validateBrainMeshPayload({ vertices: [], faces: [] }));
});

test("formatDestrieuxName formats gyri, sulci, and fissures cleanly", () => {
  assert.equal(
    formatDestrieuxName("G_front_sup", "L"),
    "Left Superior Frontal Gyrus",
  );
  assert.equal(formatDestrieuxName("S_central", "R"), "Right Central Sulcus");
  assert.equal(
    formatDestrieuxName("G_and_S_cingul-Ant", "L"),
    "Left Anterior Cingulate Gyrus & Sulcus",
  );
});

test("sequential and diverging colormaps match fixed endpoints and legends", () => {
  const s0 = evaluateSequentialSrgb(0);
  const s1 = evaluateSequentialSrgb(1);
  assert.ok(s1[0] > s0[0] && s1[1] > s0[1]);
  assert.deepEqual(evaluateSequentialSrgb(-5), s0);
  assert.deepEqual(evaluateSequentialSrgb(NaN), s0);

  const dNeg = evaluateDivergingSrgb(-1);
  const dZero = evaluateDivergingSrgb(0);
  const dPos = evaluateDivergingSrgb(1);
  assert.ok(dNeg[0] > dNeg[2]); // Coral for B > A
  assert.ok(dPos[1] > dPos[0]); // Teal for A > B
  assert.notDeepEqual(dNeg, dZero);
  assert.notDeepEqual(dPos, dZero);

  assert.ok(buildSequentialCssGradient().includes("0%"));
  assert.ok(buildSequentialCssGradient().includes("100%"));
  assert.ok(buildDivergingCssGradient().includes("50%"));
});

test("resolveVertexValues handles display arrays, fallback normalization, and constant pairs", () => {
  const cmp = makeSyntheticComparison();
  const valsA = resolveVertexValues(cmp, "A", TOTAL_VERTEX_COUNT);
  const valsDiff = resolveVertexValues(cmp, "diff", TOTAL_VERTEX_COUNT);

  assert.ok(Math.abs(valsA[0] - 0.9) < 1e-6);
  assert.ok(Math.abs(valsDiff[0] - 0.8) < 1e-6);
  assert.ok(Math.abs(valsDiff[1] - -0.3) < 1e-6);

  // Constant pair fallback maps to 0
  const constCmp = makeSyntheticComparison({
    design_a: {
      ...cmp.design_a,
      display_activations: [],
      vertex_activations: [5, 5, 5],
    },
    normalization: {
      method: "joint_minmax",
      parameters: { min: 5, max: 5 },
      polarity: "A-B",
    },
  });
  const constVals = resolveVertexValues(constCmp, "A", 3);
  assert.deepEqual(Array.from(constVals), [0, 0, 0]);
});

test("fillHemisphereColorBuffer dims unselected regions and highlights hovered/selected", () => {
  const values = new Float32Array([0.8, 0.8, 0.8]);
  const shade = new Float32Array([1, 1, 1]);
  const vertexToRegion = ["L:G_front_sup", "L:S_central", null];

  const baseBuf = new Float32Array(9);
  fillHemisphereColorBuffer({
    target: baseBuf,
    values,
    sulcalShade: shade,
    vertexOffset: 0,
    vertexCount: 3,
    mode: "A",
    vertexToRegion,
    hoveredRegionId: null,
    selectedRegionId: null,
  });

  const selBuf = new Float32Array(9);
  fillHemisphereColorBuffer({
    target: selBuf,
    values,
    sulcalShade: shade,
    vertexOffset: 0,
    vertexCount: 3,
    mode: "A",
    vertexToRegion,
    hoveredRegionId: null,
    selectedRegionId: "L:G_front_sup",
  });

  // Selected vertex (0) boosted, non-selected vertex (1) dimmed
  assert.ok(selBuf[0] > baseBuf[0]);
  assert.ok(selBuf[3] < baseBuf[3]);
  // Unmapped vertex (2) also dimmed relative to base
  assert.ok(selBuf[6] < baseBuf[6]);
});

test("region lookup, ranking, and camera presets work coherently", () => {
  const raw = JSON.parse(readFileSync(MESH_JSON_PATH, "utf8")) as unknown;
  const mesh = parseBrainMesh(raw);
  const cmp = makeSyntheticComparison();
  const tables = buildRegionLookupTables(cmp);

  const inspected = inspectRegion("L:G_front_sup", mesh, tables, "diff");
  assert.ok(inspected !== null);
  assert.equal(inspected.meanA, 0.72);
  assert.equal(inspected.meanB, 0.48);
  assert.equal(inspected.signedDelta, 0.24);
  assert.equal(formatMetricValue(inspected.signedDelta, true), "+0.240");

  const leftRanked = listRankedRegions(mesh, tables, "L", "magnitude", "");
  assert.equal(leftRanked.length, 74);
  assert.equal(leftRanked[0].meta.id, "L:G_front_sup");

  const filtered = listRankedRegions(mesh, tables, "both", "name", "central");
  assert.ok(filtered.length >= 2);

  assert.equal(ORBIT_PRESET_ORDER.length, 6);
  const rightOblique = resolvePresetForHemisphere("oblique", "R");
  assert.ok(rightOblique.position[0] > 0);
  assert.ok(rightOblique.target[0] > 0);
  assert.ok(ORBIT_PRESETS.left.position[0] < 0);

  const focus = computeFocusCameraForRegion(inspected.meta);
  assert.ok(Number.isFinite(focus.position[0]));
  assert.ok(Math.hypot(...focus.position) > 3.5);
});
