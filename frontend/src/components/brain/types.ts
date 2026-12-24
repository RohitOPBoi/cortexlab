import type React from "react";
import type {
  CompareResponse,
  Design,
  Region,
  Signal,
  SignalMap,
} from "../../../../contracts/comparison";

export type { CompareResponse, Design, Region, Signal, SignalMap };

export type ViewMode = "A" | "B" | "diff";

export type HemisphereFilter = "both" | "L" | "R";

export type OrbitPresetId =
  | "oblique"
  | "left"
  | "right"
  | "dorsal"
  | "anterior"
  | "posterior";

export interface BrainMeshPayload {
  vertices: [number, number, number][];
  faces: [number, number, number][];
  regionMap: Record<string, number[]>;
}

export interface RegionMeta {
  id: string;
  key: string;
  hemisphere: "L" | "R";
  displayName: string;
  vertexCount: number;
  centroid: [number, number, number];
}

export interface ParsedBrainMesh {
  vertexCount: number;
  lhVertexCount: number;
  rhVertexCount: number;
  lhPositions: Float32Array;
  rhPositions: Float32Array;
  lhNormals: Float32Array;
  rhNormals: Float32Array;
  lhIndices: Uint32Array;
  rhIndices: Uint32Array;
  lhSulcalShade: Float32Array;
  rhSulcalShade: Float32Array;
  vertexToRegion: (string | null)[];
  regionVertices: Map<string, Uint32Array>;
  regionMeta: Map<string, RegionMeta>;
  regionsOrdered: RegionMeta[];
  center: [number, number, number];
  boundingRadius: number;
}

export interface RegionInspection {
  meta: RegionMeta;
  meanA: number | null;
  meanB: number | null;
  signedDelta: number | null;
  activeValue: number | null;
}

export interface BrainStageActions {
  focusRegion: (regionId: string) => void;
}

export interface BrainStageProps {
  actions?: React.Ref<BrainStageActions>;
  selectedRegionId: string | null;
  comparison: CompareResponse;
  className?: string;
  style?: React.CSSProperties;
  initialMode?: ViewMode;
  onRegionSelect?: (regionId: string | null) => void;
  onFrameReady?: () => void;
}
