export type Signal = "focus" | "reward" | "emotional_pull" | "processing_demand";
export type SignalMap = Record<Signal, number>;
export type Region = { id: string; hemisphere: "L" | "R"; label: string; mean: number };
export type Design = { image_metrics?: { brightness: number; contrast: number; edge_density: number } | null; image_reference: string; vertex_activations: number[]; display_activations: number[]; regions: Region[]; composite_signals: SignalMap };
export type CompareResponse = {
  thumbnail_review?: {
    pick: "A" | "B" | "TIE";
    model: string;
    video_title: string;
    summary: string;
    reasons: string[];
    suggestions: string[];
    score_a: number;
    score_b: number;
    metrics: {label: string; a: number; b: number}[];
  } | null;
  schema_version: "1.0"; comparison_id: string;
  provenance: "synthetic_demo" | "precomputed_model" | "live_model";
  model_info: {name: string; mesh: "fsaverage5"; order: "LH_RH"};
  visual_similarity?: number | null;
  design_a: Design; design_b: Design;
  difference: {signed_vertex_deltas: number[]; signed_region_deltas: Record<string, number>; composite_deltas: SignalMap};
  normalization: {method: "joint_minmax"; parameters: {min: number; max: number}; polarity: "A-B"};
  interpretation: {preferred_design: "A" | "B" | "INCONCLUSIVE"; confidence_qualifier: string; summary: string; recommendations: string[]; limitations: string[]};
};
