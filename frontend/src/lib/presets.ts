import manifestJson from "../../public/presets/manifest.json";
import type { PresetId, PresetManifest, PresetMeta } from "@/types/comparison";

export const PRESET_MANIFEST: PresetManifest = manifestJson as PresetManifest;

export const PRESETS: readonly PresetMeta[] = PRESET_MANIFEST.presets;

export const PRESET_IDS: readonly PresetId[] = [
  "landing",
  "portrait",
  "infographic",
  "interface",
];

export function isPresetId(value: string): value is PresetId {
  return PRESET_IDS.includes(value as PresetId);
}

export function getPresetById(id: PresetId): PresetMeta {
  const found = PRESETS.find((preset) => preset.id === id);
  if (!found) {
    throw new Error(`Unknown preset ID: ${id}`);
  }
  return found;
}
