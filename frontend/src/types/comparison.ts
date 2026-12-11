export type {
  CompareResponse,
  Design,
  Region,
  Signal,
  SignalMap,
} from "../../../contracts/comparison";

export type PresetId = "landing" | "portrait" | "infographic" | "interface";

export interface PresetMeta {
  id: PresetId;
  order: number;
  title: string;
  category: string;
  subtitle: string;
  description: string;
  design_a_label: string;
  design_b_label: string;
  design_a_notes: string;
  design_b_notes: string;
  hypothesis_focus: string;
  dimensions: { width: number; height: number };
  assets: {
    comparison: string;
    design_a: string;
    design_b: string;
  };
}

export interface PresetManifest {
  schema_version: "1.0";
  generated_by: string;
  polarity: "A-B";
  normalization: "joint_minmax";
  presets: PresetMeta[];
}

export interface BackendHealth {
  ok: boolean;
  status: "online" | "offline" | "error";
  live_enabled: boolean;
  mock_gpu: boolean;
  live_compare: boolean;
  message: string;
}

export interface QaEntry {
  id: string;
  question: string;
  answer: string;
  source: "offline_grounded" | "backend_chat" | "backend_explain";
  citations: string[];
  timestamp: string;
}

export type PreviewMode = "side-by-side" | "wipe" | "focus-a" | "focus-b";
