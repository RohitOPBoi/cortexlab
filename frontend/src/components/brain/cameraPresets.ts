import type { HemisphereFilter, OrbitPresetId } from "./types";

export interface OrbitPreset {
  id: OrbitPresetId;
  label: string;
  shortLabel: string;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

export const DEFAULT_ORBIT_PRESET: OrbitPresetId = "oblique";

/**
 * Camera presets in Three.js Y-up coordinates (Right=+X, Superior=+Y, Posterior=+Z, Anterior=-Z).
 */
export const ORBIT_PRESETS: Record<OrbitPresetId, OrbitPreset> = {
  oblique: {
    id: "oblique",
    label: "Oblique Lateral",
    shortLabel: "Oblique",
    position: [-4.65, 1.05, -1.5],
    target: [0, 0, 0],
  },
  left: {
    id: "left",
    label: "Left Lateral",
    shortLabel: "Left",
    position: [-4.45, 0.15, 0.0],
    target: [0, 0, 0],
  },
  right: {
    id: "right",
    label: "Right Lateral",
    shortLabel: "Right",
    position: [4.45, 0.15, 0.0],
    target: [0, 0, 0],
  },
  dorsal: {
    id: "dorsal",
    label: "Dorsal (Top)",
    shortLabel: "Top",
    position: [0.0, 4.55, 0.35],
    target: [0, 0, 0],
  },
  anterior: {
    id: "anterior",
    label: "Anterior (Front)",
    shortLabel: "Front",
    position: [0.0, 0.2, -4.55],
    target: [0, 0, 0],
  },
  posterior: {
    id: "posterior",
    label: "Posterior (Back)",
    shortLabel: "Back",
    position: [0.0, 0.2, 4.55],
    target: [0, 0, 0],
  },
};

export const ORBIT_PRESET_ORDER: readonly OrbitPresetId[] = [
  "oblique",
  "left",
  "right",
  "dorsal",
  "anterior",
  "posterior",
];

/**
 * Adjusts camera target subtly when isolating a single hemisphere so it stays centered.
 */
export function resolvePresetForHemisphere(
  presetId: OrbitPresetId,
  hemisphere: HemisphereFilter,
): {
  position: [number, number, number];
  target: [number, number, number];
} {
  const preset = ORBIT_PRESETS[presetId];
  const xOffset = hemisphere === "L" ? -0.68 : hemisphere === "R" ? 0.68 : 0;

  if (presetId === "oblique" && hemisphere === "R") {
    return {
      position: [-preset.position[0] + xOffset, preset.position[1], preset.position[2]],
      target: [xOffset, preset.target[1], preset.target[2]],
    };
  }

  return {
    position: [
      preset.position[0] + xOffset,
      preset.position[1],
      preset.position[2],
    ],
    target: [xOffset, preset.target[1], preset.target[2]],
  };
}
