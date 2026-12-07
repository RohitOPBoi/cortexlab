from functools import lru_cache
import json
from pathlib import Path
import numpy as np

N_VERTICES = 20484
ROOT = Path(__file__).resolve().parents[1]
SIGNAL_KEYS = ("focus", "reward", "emotional_pull", "processing_demand")
# Illustrative cortical groupings, not validated psychological measurements.
GROUPS = {"focus": ("front", "pariet"), "reward": ("orbital", "cingul"),
          "emotional_pull": ("insula", "temporal"), "processing_demand": ("occipital", "pariet")}

@lru_cache(maxsize=1)
def atlas():
    mesh = json.loads((ROOT / "frontend/public/brain/mesh.json").read_text())
    if len(mesh["vertices"]) != N_VERTICES:
        raise ValueError("Expected fsaverage5 mesh")
    return split_regions(mesh["regionMap"], N_VERTICES)

def split_regions(region_map, count):
    if count % 2:
        raise ValueError("hemispheres must have equal vertex counts")
    result, seen = {}, set()
    for label, indices in sorted(region_map.items()):
        for index in indices:
            if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < count or index in seen:
                raise ValueError("invalid or multiply mapped vertex")
            seen.add(index)
        for hemisphere, low, high in (("L", 0, count//2), ("R", count//2, count)):
            selected = [i for i in indices if low <= i < high]
            if selected:
                result[f"{hemisphere}:{label}"] = selected
    return result

def normalize_pair(a, b):
    a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
    if a.ndim != 1 or a.shape != b.shape or not a.size or not np.isfinite(a).all() or not np.isfinite(b).all():
        raise ValueError("Expected equal nonempty finite one-dimensional arrays")
    low, high = float(min(a.min(), b.min())), float(max(a.max(), b.max()))
    # Scale first to prevent overflow for opposite extreme finite values.
    scale = max(abs(low), abs(high)) or 1.0
    width = high/scale - low/scale
    if high == low:
        return np.zeros_like(a), np.zeros_like(b), low, high
    return np.clip((a/scale-low/scale)/width, 0, 1), np.clip((b/scale-low/scale)/width, 0, 1), low, high

def regional_means(values, mapping):
    return [{"id": key, "hemisphere": key[0], "label": key[2:],
             "mean": float(np.mean(np.asarray(values)[indices]))} for key, indices in mapping.items()]

def composites(regions):
    output = {}
    for signal, fragments in GROUPS.items():
        selected = [r["mean"] for r in regions if any(f in r["label"].lower() for f in fragments)]
        if not selected:
            raise ValueError(f"No cortical regions for {signal}")
        output[signal] = float(np.mean(selected))
    return output
