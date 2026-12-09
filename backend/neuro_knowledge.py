"""Curated cortical-surface neuroaesthetics knowledge base with genuine citations.

All descriptions are restricted to cortical surface anatomy (Destrieux atlas on
fsaverage5) and testable design hypotheses. No measured-human, subcortical, or
diagnostic claims are made.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable


@dataclass(frozen=True)
class Citation:
    id: str
    authors: str
    year: int
    title: str
    venue: str
    doi: str

    def format_short(self) -> str:
        return f"{self.authors} ({self.year}), \"{self.title},\" {self.venue} (DOI: {self.doi})"


CITATIONS: dict[str, Citation] = {
    "destrieux2010": Citation(
        id="destrieux2010",
        authors="Destrieux, C., Fischl, B., Dale, A., & Halgren, E.",
        year=2010,
        title="Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature",
        venue="NeuroImage, 53(1), 1-15",
        doi="10.1016/j.neuroimage.2010.06.010",
    ),
    "fischl1999": Citation(
        id="fischl1999",
        authors="Fischl, B., Sereno, M. I., & Dale, A. M.",
        year=1999,
        title="Cortical surface-based analysis II: Inflation, flattening, and a surface-based coordinate system",
        venue="NeuroImage, 9(2), 195-207",
        doi="10.1006/nimg.1998.0396",
    ),
    "chatterjee2014": Citation(
        id="chatterjee2014",
        authors="Chatterjee, A., & Vartanian, O.",
        year=2014,
        title="Neuroaesthetics",
        venue="Trends in Cognitive Sciences, 18(7), 370-375",
        doi="10.1016/j.tics.2014.03.003",
    ),
    "reber2004": Citation(
        id="reber2004",
        authors="Reber, R., Schwarz, N., & Winkielman, P.",
        year=2004,
        title="Processing fluency and aesthetic pleasure: Is beauty in the perceiver's processing experience?",
        venue="Personality and Social Psychology Review, 8(4), 364-382",
        doi="10.1207/s15327957pspr0804_3",
    ),
    "corbetta2002": Citation(
        id="corbetta2002",
        authors="Corbetta, M., & Shulman, G. L.",
        year=2002,
        title="Control of goal-directed and stimulus-driven attention in the brain",
        venue="Nature Reviews Neuroscience, 3(3), 201-215",
        doi="10.1038/nrn755",
    ),
    "kringelbach2005": Citation(
        id="kringelbach2005",
        authors="Kringelbach, M. L.",
        year=2005,
        title="The human orbitofrontal cortex: linking reward to hedonic experience",
        venue="Nature Reviews Neuroscience, 6(9), 691-702",
        doi="10.1038/nrn1747",
    ),
}

SCIENTIFIC_CAVEATS: tuple[str, ...] = (
    "No measured-human, subcortical, or diagnostic claims are supported by these cortical proxies.",
    "Composite signals (focus, reward, emotional_pull, processing_demand) are illustrative cortical groupings, not validated psychological measurements.",
    "Joint min/max normalization scales Design A and Design B together onto [0, 1] and signed differences A - B onto [-1, 1]; scores are pair-specific and not comparable across separate comparisons.",
    "The fsaverage5 cortical mesh models 20,484 pial surface vertices (10,242 LH followed by 10,242 RH) across 148 bilateral Destrieux regions (18,715 mapped vertices; unmapped vertices are excluded from regional means).",
)

SIGNAL_KNOWLEDGE: dict[str, dict] = {
    "focus": {
        "label": "Focus (Frontoparietal Proxy)",
        "atlas_fragments": ("front", "pariet"),
        "anatomical_scope": (
            "Mean normalized activation across Destrieux frontal and parietal cortical regions, "
            "including dorsal attention and executive control territories."
        ),
        "design_hypothesis": (
            "Higher relative focus proxy in one design suggests a hypothesis of stronger visual "
            "salience or attentional orienting differences that can be tested with eye-tracking or task-completion studies."
        ),
        "caveat": (
            "Cortical frontoparietal activity reflects stimulus-driven and goal-directed attentional demand alike; "
            "higher values do not distinguish clear focal hierarchy from competing visual distractions."
        ),
        "citations": ("corbetta2002", "destrieux2010"),
    },
    "reward": {
        "label": "Reward (Orbitofrontal-Cingulate Proxy)",
        "atlas_fragments": ("orbital", "cingul"),
        "anatomical_scope": (
            "Mean normalized activation across Destrieux orbital frontal and cingulate cortical parcels."
        ),
        "design_hypothesis": (
            "A positive A - B delta indicates higher predicted cortical valuation-network engagement for Design A, "
            "motivating an A/B preference or subjective rating test rather than proving user preference."
        ),
        "caveat": (
            "Surface-only cortical predictions exclude subcortical reward structures (such as ventral striatum and amygdala) "
            "and cannot establish trust, liking, or conversion."
        ),
        "citations": ("kringelbach2005", "chatterjee2014"),
    },
    "emotional_pull": {
        "label": "Emotional Pull (Insular-Temporal Proxy)",
        "atlas_fragments": ("insula", "temporal"),
        "anatomical_scope": (
            "Mean normalized activation across Destrieux insular and temporal cortical regions, "
            "spanning salience-related insula and high-level visual/semantic temporal cortex."
        ),
        "design_hypothesis": (
            "Differences here suggest a hypothesis around affective salience or semantic/object-recognition load "
            "(for example, imagery, typography, or layout contrast) to validate with user interviews."
        ),
        "caveat": (
            "Insular and temporal cortical responses are non-specific to valence; elevated activity does not distinguish "
            "positive engagement from friction or surprise."
        ),
        "citations": ("chatterjee2014", "destrieux2010"),
    },
    "processing_demand": {
        "label": "Processing Demand (Occipitoparietal Proxy)",
        "atlas_fragments": ("occipital", "pariet"),
        "anatomical_scope": (
            "Mean normalized activation across Destrieux occipital and parietal cortical regions "
            "associated with early-to-mid visual feature extraction and spatial integration."
        ),
        "design_hypothesis": (
            "Higher processing demand suggests greater visual complexity, contrast, or spatial density; "
            "per processing-fluency theory, testing whether simplification improves comprehension is warranted."
        ),
        "caveat": (
            "Greater visual cortical demand can reflect either rich informative detail or visual clutter; "
            "behavioral fluency metrics are needed to disambiguate."
        ),
        "citations": ("reber2004", "fischl1999"),
    },
}

REGION_ANATOMY: dict[str, str] = {
    "G_cuneus": "Cuneus gyrus (medial occipital visual cortex; early retinotopic and spatial feature processing).",
    "Pole_occipital": "Occipital pole (primary visual cortex V1/V2 boundary; local contrast, edges, and color density).",
    "S_calcarine": "Calcarine sulcus (primary visual cortex V1; low-level luminance and orientation sensitivity).",
    "G_occipital_middle": "Middle occipital gyrus (extrastriate visual cortex; contour and mid-level form integration).",
    "G_occipital_sup": "Superior occipital gyrus (dorsal extrastriate cortex; spatial layout and peripheral visual flow).",
    "G_oc-temp_lat-fusifor": "Lateral occipito-temporal fusiform gyrus (ventral visual stream; complex objects, faces, and typographic forms).",
    "G_oc-temp_med-Lingual": "Lingual gyrus (medial occipito-temporal cortex; visual texture and word/letter-form processing).",
    "G_oc-temp_med-Parahip": "Parahippocampal gyrus (ventral medial temporal cortex; spatial scene and layout context).",
    "G_pariet_inf-Angular": "Angular gyrus (inferior parietal lobule; cross-modal semantic and spatial attention integration).",
    "G_pariet_inf-Supramar": "Supramarginal gyrus (inferior parietal lobule; phonological and visuospatial working memory).",
    "G_parietal_sup": "Superior parietal lobule (dorsal attention network; top-down spatial orienting).",
    "S_intrapariet_and_P_trans": "Intraparietal and transverse parietal sulci (visuomotor and attentional priority mapping).",
    "G_precuneus": "Precuneus (medial parietal cortex; visuospatial imagery and episodic context).",
    "G_front_sup": "Superior frontal gyrus (dorsal prefrontal cortex; executive planning and sustained attention).",
    "G_front_middle": "Middle frontal gyrus (dorsolateral prefrontal cortex; working memory and cognitive control).",
    "G_front_inf-Orbital": "Orbital part of inferior frontal gyrus (ventrolateral prefrontal/orbitofrontal border; evaluative appraisal).",
    "G_orbital": "Orbital gyri (orbitofrontal cortex; cortical valuation and outcome expectancy).",
    "G_and_S_cingul-Ant": "Anterior cingulate gyrus and sulcus (cognitive control, conflict monitoring, and salience).",
    "G_and_S_cingul-Mid-Ant": "Middle-anterior cingulate gyrus and sulcus (attentional allocation and response selection).",
    "G_Ins_lg_and_S_cent_ins": "Long insular gyrus and central insular sulcus (interoceptive and salience-network cortical hub).",
    "G_insular_short": "Short insular gyri (anterior insula; salience detection and affective arousal).",
    "Pole_temporal": "Temporal pole (anterior temporal cortex; high-level semantic and conceptual associations).",
    "G_temp_sup-Lateral": "Lateral superior temporal gyrus (auditory-visual and social-contextual integration).",
}


def describe_region(region_id: str) -> str:
    """Return a concise anatomical description for an L:/R: Destrieux region ID."""
    hemi = ""
    key = region_id
    if region_id.startswith(("L:", "R:")):
        hemi = "Left hemisphere " if region_id[0] == "L" else "Right hemisphere "
        key = region_id[2:]
    if key in REGION_ANATOMY:
        return f"{hemi}{REGION_ANATOMY[key]}"
    readable = (
        key.replace("G_and_S_", "gyrus and sulcus of ")
        .replace("G_", "gyrus ")
        .replace("S_", "sulcus ")
        .replace("_", " ")
        .replace("-", " ")
    )
    return f"{hemi}Destrieux cortical parcel ({readable})."


def select_citations(citation_ids: Iterable[str]) -> list[Citation]:
    """Return unique genuine Citation objects preserving order."""
    seen: set[str] = set()
    items: list[Citation] = []
    for cid in citation_ids:
        if cid in CITATIONS and cid not in seen:
            seen.add(cid)
            items.append(CITATIONS[cid])
    return items


def relevant_knowledge(comparison, question: str = "", top_k: int = 5) -> dict:
    """Select relevant cortical knowledge, top regions, and genuine citations for a comparison."""
    q = (question or "").lower()
    region_deltas = comparison.difference.signed_region_deltas
    sorted_regions = sorted(region_deltas.items(), key=lambda kv: abs(kv[1]), reverse=True)[:top_k]

    top_regions = [
        {
            "id": rid,
            "delta": float(delta),
            "direction": "A > B" if delta > 0 else ("B > A" if delta < 0 else "equal"),
            "anatomy": describe_region(rid),
        }
        for rid, delta in sorted_regions
    ]

    # Pick signals either mentioned in question or sorted by |composite_delta|
    deltas = comparison.difference.composite_deltas.model_dump()
    matched_signals = [
        key for key in deltas
        if key.replace("_", " ") in q or key in q
    ]
    if not matched_signals:
        matched_signals = [
            k for k, _ in sorted(deltas.items(), key=lambda kv: abs(kv[1]), reverse=True)
        ]

    signal_entries = []
    citation_ids: list[str] = ["destrieux2010", "fischl1999"]
    for key in matched_signals:
        info = SIGNAL_KNOWLEDGE[key]
        signal_entries.append({"signal": key, "delta": float(deltas[key]), **info})
        citation_ids.extend(info["citations"])

    if any(w in q for w in ("fluency", "clutter", "complex", "demand", "simple")):
        citation_ids.append("reber2004")
    if any(w in q for w in ("prefer", "winner", "better", "aesthetic", "trust")):
        citation_ids.extend(["chatterjee2014", "kringelbach2005"])

    citations = select_citations(citation_ids)
    return {
        "top_regions": top_regions,
        "signals": signal_entries,
        "citations": [
            {
                "id": c.id,
                "authors": c.authors,
                "year": c.year,
                "title": c.title,
                "venue": c.venue,
                "doi": c.doi,
                "formatted": c.format_short(),
            }
            for c in citations
        ],
        "caveats": list(SCIENTIFIC_CAVEATS),
    }
