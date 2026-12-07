"""Deterministic synthetic mapping and paired mathematical summaries."""
import hashlib
import numpy as np
from PIL import Image
from .models import CompareResponse, N_VERTICES

from .science import ROOT, SIGNAL_KEYS, atlas, split_regions, normalize_pair, regional_means, composites

def synthetic_raw(image: Image.Image):
    rgb = np.asarray(image.convert("RGB").resize((32, 32), Image.Resampling.BILINEAR), dtype=float)/255
    features = np.r_[rgb.mean(axis=(0, 1)), rgb.std(), np.abs(np.diff(rgb, axis=0)).mean(), np.abs(np.diff(rgb, axis=1)).mean()]
    index = np.arange(N_VERTICES, dtype=float)
    basis = np.stack([0.5 + 0.5*np.sin(index*(k+1)*0.0031 + k) for k in range(6)])
    return features @ basis / 6

def build_comparison(a, b, image_a="upload:a", image_b="upload:b", *, provenance="synthetic_demo", comparison_id=None):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    if a.shape != (N_VERTICES,) or b.shape != (N_VERTICES,):
        raise ValueError("Expected 20484 vertices per design")
    na, nb, low, high = normalize_pair(a, b)
    mapping = atlas()
    ra, rb = regional_means(na, mapping), regional_means(nb, mapping)
    ca, cb = composites(ra), composites(rb)
    digest = hashlib.sha256(a.astype("<f8").tobytes()+b.astype("<f8").tobytes()+provenance.encode()).hexdigest()[:24]
    def design(raw, normalized, regions, signals, reference):
        return dict(image_reference=reference, vertex_activations=raw.tolist(), display_activations=normalized.tolist(), regions=regions, composite_signals=signals)
    synthetic = provenance == "synthetic_demo"
    return CompareResponse.model_validate(dict(
        comparison_id=comparison_id or digest, provenance=provenance,
        model_info={"name": "Synthetic RGB demonstration v1" if synthetic else "Optional TRIBE adapter"},
        design_a=design(a, na, ra, ca, image_a), design_b=design(b, nb, rb, cb, image_b),
        difference=dict(signed_vertex_deltas=(na-nb).tolist(), signed_region_deltas={x["id"]: x["mean"]-y["mean"] for x,y in zip(ra,rb)}, composite_deltas={k:ca[k]-cb[k] for k in SIGNAL_KEYS}),
        normalization=dict(parameters={"min":low,"max":high}),
        interpretation=dict(preferred_design="INCONCLUSIVE", confidence_qualifier="Synthetic demonstration; no empirical confidence" if synthetic else "Model prediction; not measured human evidence",
            summary=("Synthetic demonstration. " if synthetic else "Model prediction. ")+"Positive differences mean A exceeds B on the paired normalized scale; these proxies do not establish preference.",
            recommendations=["Use a controlled design study to evaluate any design hypothesis."],
            limitations=["No measured-human, subcortical or diagnostic claims.", "Composite names are illustrative cortical proxies, not validated psychological measures.", "Joint normalization is pair-specific; scores are not comparable across pairs."])))

PRESET_COLORS = {"landing": ((235,165,70),(70,110,180)), "portrait": ((185,110,140),(115,165,130)), "infographic": ((65,185,190),(225,145,85)), "interface": ((85,100,215),(170,190,95))}

def preset(name):
    a,b = PRESET_COLORS[name]
    result = build_comparison(synthetic_raw(Image.new("RGB", (32,32), a)), synthetic_raw(Image.new("RGB", (32,32), b)), f"/presets/{name}/a.png", f"/presets/{name}/b.png", comparison_id=f"synthetic-{name}-v1")
    result.interpretation.limitations.append("Preset signals use fixed synthetic color swatches independently of the displayed artwork.")
    return result
