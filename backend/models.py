"""Strict transport contract; arrays always use fsaverage5 LH then RH."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

import numpy as np
from .science import N_VERTICES, atlas, composites, normalize_pair, regional_means
Unit = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Signed = Annotated[float, Field(ge=-1, le=1, allow_inf_nan=False)]
Finite = Annotated[float, Field(allow_inf_nan=False)]

class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Signals(Model):
    focus: Unit
    reward: Unit
    emotional_pull: Unit
    processing_demand: Unit

class SignalDeltas(Model):
    focus: Signed
    reward: Signed
    emotional_pull: Signed
    processing_demand: Signed

class Region(Model):
    id: str = Field(pattern=r"^[LR]:.+")
    hemisphere: Literal["L", "R"]
    label: str
    mean: Unit

    @model_validator(mode="after")
    def hemisphere_matches(self):
        if self.id != f"{self.hemisphere}:{self.label}":
            raise ValueError("region ID must retain hemisphere and original atlas key")
        return self

class ImageMetrics(Model):
    brightness: Unit
    contrast: Unit
    edge_density: Unit

class Design(Model):
    image_metrics: ImageMetrics | None = None
    image_reference: str
    vertex_activations: list[Finite] = Field(min_length=N_VERTICES, max_length=N_VERTICES)
    display_activations: list[Unit] = Field(min_length=N_VERTICES, max_length=N_VERTICES)
    regions: list[Region]
    composite_signals: Signals

class Difference(Model):
    signed_vertex_deltas: list[Signed] = Field(min_length=N_VERTICES, max_length=N_VERTICES)
    signed_region_deltas: dict[str, Signed]
    composite_deltas: SignalDeltas

class Parameters(Model):
    min: Finite
    max: Finite

class Normalization(Model):
    method: Literal["joint_minmax"] = "joint_minmax"
    parameters: Parameters
    polarity: Literal["A-B"] = "A-B"

class ModelInfo(Model):
    name: str
    mesh: Literal["fsaverage5"] = "fsaverage5"
    order: Literal["LH_RH"] = "LH_RH"

class Interpretation(Model):
    preferred_design: Literal["A", "B", "INCONCLUSIVE"]
    confidence_qualifier: str
    summary: str
    recommendations: list[str]
    limitations: list[str]

Points = Annotated[int, Field(ge=0, le=100)]

class ThumbnailMetric(Model):
    label: str
    a: Points
    b: Points

class ThumbnailReview(Model):
    pick: Literal["A", "B", "TIE"]
    summary: str
    model: str
    video_title: str = ""
    reasons: list[str]
    suggestions: list[str]
    score_a: Points
    score_b: Points
    metrics: list[ThumbnailMetric]

class CompareResponse(Model):
    thumbnail_review: ThumbnailReview | None = None
    schema_version: Literal["1.0"] = "1.0"
    comparison_id: str
    provenance: Literal["synthetic_demo", "precomputed_model", "live_model"]
    model_info: ModelInfo
    design_a: Design
    design_b: Design
    difference: Difference
    normalization: Normalization
    interpretation: Interpretation
    visual_similarity: Unit | None = None

    @model_validator(mode="after")
    def check_paired_values(self):
        a, b = self.design_a, self.design_b
        left, right, low, high = normalize_pair(a.vertex_activations, b.vertex_activations)
        limits = self.normalization.parameters
        if (limits.min, limits.max) != (low, high):
            raise ValueError("normalization bounds must match paired raw arrays")

        def check_values(actual, expected, field):
            if not np.allclose(actual, expected, rtol=0, atol=1e-8):
                raise ValueError(f"{field} disagrees with paired raw arrays")

        def check_mapping(actual, expected, field):
            if actual.keys() != expected.keys():
                raise ValueError(f"{field} contains missing or unexpected keys")
            check_values([actual[key] for key in expected], list(expected.values()), field)

        for design, values in ((a, left), (b, right)):
            check_values(design.display_activations, values, "display_activations")
            rows = regional_means(values, atlas())
            means = {r.id: r.mean for r in design.regions}
            if len(means) != len(design.regions):
                raise ValueError("duplicate region")
            check_mapping(means, {r["id"]: r["mean"] for r in rows}, "regions")
            check_mapping(design.composite_signals.model_dump(), composites(rows), "signals")

        check_values(self.difference.signed_vertex_deltas, left - right, "vertex deltas")
        b_regions = {r.id: r.mean for r in b.regions}
        check_mapping(self.difference.signed_region_deltas,
                      {r.id: r.mean - b_regions[r.id] for r in a.regions}, "region deltas")
        b_signals = b.composite_signals.model_dump()
        check_mapping(self.difference.composite_deltas.model_dump(),
                      {k: v - b_signals[k] for k, v in a.composite_signals.model_dump().items()}, "composite deltas")
        return self

class Question(Model):
    comparison_id: str = Field(min_length=1, max_length=128)
    question: str = Field(default="Explain this comparison", min_length=1, max_length=2000)
