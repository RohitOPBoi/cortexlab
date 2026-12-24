"""Evidence-based cortical interpretation, follow-up intents, and optional GenAI support.

Default behavior is 100% deterministic and offline. Optional Google GenAI SDK
support requires explicit configuration (GENAI_ENABLED=true and GEMINI_API_KEY)
and never attaches paired image bytes unless both images are present and
explicitly consented.
"""
from __future__ import annotations

import json
import os
import re
from typing import Any, Iterator

from .neuro_knowledge import CITATIONS, SIGNAL_KNOWLEDGE, relevant_knowledge

INTENTS: tuple[str, ...] = (
    "image_measurements",
    "verdict_and_preference",
    "normalization_and_scale",
    "regional_anatomy",
    "composite_signals",
    "methodology_and_limitations",
    "design_recommendations",
)

SIGNIFICANT_DELTA = 0.03
NET_VERDICT_THRESHOLD = 0.04
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

_INTENT_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("image_measurements", ("bright", "contrast", "edge density", "similarity", "image measurements", "squeezenet")),
    ("normalization_and_scale", (
        "normaliz", "scale", "delta", "difference", "minus", "polarity",
        "range", "-1", "+1", "joint", "minmax", "min/max",
    )),
    ("verdict_and_preference", (
        "prefer", "winner", "better", "trust", "choose", "verdict", "which design",
        "win", "best", "which thumbnail", "click", "title fit", "pick",
    )),
    ("methodology_and_limitations", (
        "limit", "caveat", "valid", "accurate", "human", "subcortical",
        "diagnostic", "synthetic", "live", "model", "mesh", "fsaverage5", "provenance",
    )),
    ("regional_anatomy", (
        "region", "cortex", "cortical", "hemisphere", "left", "right",
        "gyrus", "sulcus", "anatomy", "destrieux", "brain area", "where",
    )),
    ("composite_signals", (
        "signal", "composite", "focus", "reward", "emotional", "processing",
        "demand", "attention", "fluency",
    )),
    ("design_recommendations", (
        "improve", "next", "test", "experiment", "change", "actionable",
        "suggestion", "recommend", "hypothesis", "study", "a/b",
    )),
)


def _import_genai():
    try:
        from google import genai
        from google.genai import types
        return genai, types
    except ImportError:
        return None, None


def genai_available() -> bool:
    """Return True if the optional google-genai SDK is installed."""
    genai, _ = _import_genai()
    return genai is not None


def genai_configured() -> bool:
    """Return True only when GENAI_ENABLED=true, an API key is set, and SDK is installed."""
    enabled = os.getenv("GENAI_ENABLED", "false").lower() == "true"
    api_key = bool(os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY"))
    return enabled and api_key and genai_available()


def _create_genai_client():
    genai, _ = _import_genai()
    if genai is None:
        return None
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        return None
    return genai.Client(api_key=api_key)


def classify_intent(question: str) -> str:
    """Classify a follow-up question into one of the supported intents or 'overview'."""
    q = (question or "").strip().lower()
    if not q or q == "explain this comparison":
        return "overview"
    for intent, keywords in _INTENT_KEYWORDS:
        if any(kw in q for kw in keywords):
            return intent
    return "overview"


def _effect_magnitude(max_abs_delta: float) -> str:
    if max_abs_delta < 0.01:
        return "negligible"
    if max_abs_delta < 0.05:
        return "small"
    if max_abs_delta < 0.15:
        return "moderate"
    return "notable"


def evaluate_verdict(comparison) -> dict[str, Any]:
    """Compute an evidence-based structured verdict from comparison metrics."""
    deltas = comparison.difference.composite_deltas.model_dump()
    sorted_signals = sorted(deltas.items(), key=lambda kv: abs(kv[1]), reverse=True)
    dominant_signal, dominant_delta = sorted_signals[0]
    max_abs = abs(dominant_delta)
    magnitude = _effect_magnitude(max_abs)

    knowledge = relevant_knowledge(comparison, top_k=5)
    top_regions = knowledge["top_regions"]
    synthetic = comparison.provenance == "synthetic_demo"

    # Weighted hypothesis score: positive reward/focus/emotional_pull minus excess processing_demand
    net_score = (
        deltas["focus"]
        + deltas["reward"]
        + deltas["emotional_pull"]
        - 0.5 * deltas["processing_demand"]
    )

    if synthetic:
        preferred = "INCONCLUSIVE"
        confidence = "Synthetic demonstration; no empirical confidence"
    elif max_abs < SIGNIFICANT_DELTA or abs(net_score) < NET_VERDICT_THRESHOLD:
        preferred = "INCONCLUSIVE"
        confidence = "Model prediction; balanced or negligible composite differences"
    else:
        preferred = "A" if net_score > 0 else "B"
        confidence = (
            f"Model prediction ({magnitude} directional difference); "
            "not measured human evidence"
        )

    lead_dir = "A exceeds B" if dominant_delta > 0 else ("B exceeds A" if dominant_delta < 0 else "A equals B")
    provenance_label = (
        "Synthetic demonstration"
        if synthetic
        else ("Live model prediction" if comparison.provenance == "live_model" else "Precomputed model prediction")
    )

    if top_regions:
        r0 = top_regions[0]
        region_clause = (
            f" Largest regional shift is {r0['id']} (A - B = {r0['delta']:+.3f})."
        )
    else:
        region_clause = ""

    summary = (
        f"{provenance_label}. Dominant composite shift is {dominant_signal} "
        f"({lead_dir}, A - B = {dominant_delta:+.3f}, {magnitude} magnitude)."
        f"{region_clause} Positive values mean Design A exceeds Design B on the paired "
        "normalized scale; these cortical proxies do not establish preference or trust."
    )

    recommendations = _build_recommendations(deltas, top_regions, synthetic)
    limitations = list(comparison.interpretation.limitations)
    for caveat in knowledge["caveats"]:
        if caveat not in limitations:
            limitations.append(caveat)

    return {
        "preferred_design": preferred,
        "confidence_qualifier": confidence,
        "effect_magnitude": magnitude,
        "dominant_signal": dominant_signal,
        "dominant_delta": float(dominant_delta),
        "summary": summary,
        "recommendations": recommendations,
        "limitations": limitations,
        "top_regions": top_regions,
        "citations": knowledge["citations"],
    }


def _build_recommendations(
    deltas: dict[str, float],
    top_regions: list[dict[str, Any]],
    synthetic: bool,
) -> list[str]:
    recs: list[str] = []
    if synthetic:
        recs.append(
            "Synthetic demonstration only: replace synthetic RGB heuristics with a controlled "
            "human A/B or eye-tracking study before making design decisions."
        )
    if abs(deltas["processing_demand"]) >= SIGNIFICANT_DELTA:
        higher = "Design A" if deltas["processing_demand"] > 0 else "Design B"
        recs.append(
            f"{higher} shows higher occipital-parietal processing_demand (A - B = {deltas['processing_demand']:+.3f}); "
            "test whether reducing visual clutter or element density improves comprehension speed."
        )
    if abs(deltas["focus"]) >= SIGNIFICANT_DELTA:
        higher = "Design A" if deltas["focus"] > 0 else "Design B"
        recs.append(
            f"{higher} shows higher frontoparietal focus proxy (A - B = {deltas['focus']:+.3f}); "
            "verify visual hierarchy and primary call-to-action salience with first-fixation testing."
        )
    if abs(deltas["reward"]) >= SIGNIFICANT_DELTA:
        higher = "Design A" if deltas["reward"] > 0 else "Design B"
        recs.append(
            f"{higher} shows higher orbitofrontal-cingulate reward proxy (A - B = {deltas['reward']:+.3f}); "
            "evaluate subjective aesthetic appeal in a balanced preference survey."
        )
    if not recs:
        recs.append(
            "Composite proxy differences are small across all four groupings; test task completion "
            "and qualitative user feedback to differentiate the two designs."
        )
    if top_regions:
        recs.append(
            f"Inspect cortical region {top_regions[0]['id']} (A - B = {top_regions[0]['delta']:+.3f}) "
            "alongside visual layout differences as a targeted design hypothesis."
        )
    return recs


def offline_interpret(comparison, question: str = "Explain this comparison") -> dict[str, Any]:
    """Generate a deterministic, evidence-based offline response for /explain and /chat."""
    intent = classify_intent(question)
    verdict = evaluate_verdict(comparison)
    knowledge = relevant_knowledge(comparison, question=question, top_k=5)
    deltas = comparison.difference.composite_deltas.model_dump()
    norm_params = comparison.normalization.parameters

    review = comparison.thumbnail_review
    if review and intent == "verdict_and_preference":
        pick = "Test both." if review.pick == "TIE" else f"Test {review.pick} first."
        answer = (f"{pick} A scored {review.score_a}/100 and B scored {review.score_b}/100. "
                  f"{review.summary} No winner is established without audience results. "
                  "The simulated brain map does not contribute to the scores.")
    elif review and intent == "design_recommendations":
        answer = "Treat each change as a hypothesis. " + " ".join(review.suggestions)
    elif intent == "image_measurements":
        a, b = comparison.design_a.image_metrics, comparison.design_b.image_metrics
        if a and b:
            entries = [f"{key.replace('_', ' ')} {value:.1%} vs {getattr(b, key):.1%}"
                       for key, value in a.model_dump().items()]
            answer = "A vs B — " + ", ".join(entries) + "."
            if comparison.visual_similarity is not None:
                answer += (f" SqueezeNet visual similarity is {comparison.visual_similarity:.1%}."
                           " This describes image content and cannot predict preference.")
        else:
            answer = "This comparison has no image measurements."
    elif intent == "verdict_and_preference":
        answer = (
            f"No winner is established. These cortical proxies cannot establish preference, trust, "
            f"or real-world design performance. {verdict['summary']} "
            f"Current hypothesis status: {verdict['preferred_design']} ({verdict['confidence_qualifier']})."
        )
    elif intent == "normalization_and_scale":
        answer = (
            "Both designs share one joint min/max scale computed across all 20,484 vertices of the pair "
            f"(raw min = {norm_params.min:.4f}, raw max = {norm_params.max:.4f}). "
            "Display activations lie in [0, 1], and signed differences use normalized A minus B from -1 to +1; "
            "constant pairs map to zero. Scores are pair-specific and cannot be compared across different pairs."
        )
    elif intent == "regional_anatomy":
        region_lines = [
            f"{r['id']} (A - B = {r['delta']:+.3f}): {r['anatomy']}"
            for r in knowledge["top_regions"][:3]
        ]
        joined = " ".join(region_lines) if region_lines else "No mapped regional differences were found."
        answer = (
            f"Top Destrieux cortical region differences (A - B): {joined} "
            f"Reference: {CITATIONS['destrieux2010'].format_short()}"
        )
    elif intent == "composite_signals":
        sig_lines = [
            f"{k} (A={getattr(comparison.design_a.composite_signals, k):.3f}, "
            f"B={getattr(comparison.design_b.composite_signals, k):.3f}, A-B={v:+.3f})"
            for k, v in deltas.items()
        ]
        answer = (
            "Illustrative composite cortical proxies (not validated psychological measures): "
            + "; ".join(sig_lines)
            + ". "
            + SIGNAL_KNOWLEDGE[verdict["dominant_signal"]]["design_hypothesis"]
        )
    elif intent == "methodology_and_limitations":
        answer = (
            f"Provenance is '{comparison.provenance}' using model '{comparison.model_info.name}' "
            "on fsaverage5 (20,484 vertices, LH then RH). "
            + " ".join(verdict["limitations"][:3])
        )
    elif intent == "design_recommendations":
        answer = "Testable design hypotheses: " + " ".join(verdict["recommendations"])
    else:
        lim = verdict["limitations"][0] if verdict["limitations"] else ""
        answer = f"{verdict['summary']} {lim}".strip()

    return {
        "comparison_id": comparison.comparison_id,
        "intent": intent,
        "mode": "offline",
        "answer": answer,
        "summary": answer,
        "verdict": {
            "preferred_design": verdict["preferred_design"],
            "confidence_qualifier": verdict["confidence_qualifier"],
            "effect_magnitude": verdict["effect_magnitude"],
            "dominant_signal": verdict["dominant_signal"],
            "dominant_delta": verdict["dominant_delta"],
            "recommendations": verdict["recommendations"],
            "limitations": verdict["limitations"],
        },
        "top_regions": verdict["top_regions"],
        "citations": knowledge["citations"],
    }


def build_genai_contents(
    comparison,
    question: str,
    knowledge: dict[str, Any],
    *,
    image_a_bytes: bytes | None = None,
    image_b_bytes: bytes | None = None,
    image_consent: bool = False,
) -> tuple[list[Any], bool]:
    """Build prompt and optional multimodal parts.

    Paired image bytes are attached ONLY when both image_a_bytes and
    image_b_bytes are non-empty bytes AND image_consent is True.
    """
    verdict = evaluate_verdict(comparison)
    deltas = comparison.difference.composite_deltas.model_dump()
    region_text = "\n".join(
        f"- {r['id']} (A - B = {r['delta']:+.3f}): {r['anatomy']}"
        for r in knowledge["top_regions"]
    )
    signal_text = "\n".join(
        f"- {k}: A - B = {v:+.3f}"
        for k, v in deltas.items()
    )
    citation_text = "\n".join(
        f"- {c['formatted']}"
        for c in knowledge["citations"]
    )

    prompt = (
        "You are CortexLab's scientific interpretation assistant.\n"
        "STRICT RULES:\n"
        "1. Keep synthetic data visibly labeled if provenance is synthetic_demo.\n"
        "2. Make NO measured-human, subcortical, or diagnostic claims.\n"
        "3. Use anatomical descriptions and report testable design hypotheses only; "
        "do not claim cortical proxies establish trust, liking, or a definitive winner.\n"
        "4. All signed differences are normalized A minus B in [-1, 1].\n\n"
        f"Provenance: {comparison.provenance} ({comparison.model_info.name})\n"
        f"Verdict summary: {verdict['summary']}\n"
        f"Composite deltas (A - B):\n{signal_text}\n\n"
        f"Top Destrieux regions (A - B):\n{region_text}\n\n"
        f"Citations:\n{citation_text}\n\n"
        f"User question: {question}\n"
        "Respond concisely with grounded numerical evidence, anatomical context, and scientific caveats."
    )

    contents: list[Any] = [prompt]
    multimodal = False
    if (
        image_consent
        and isinstance(image_a_bytes, (bytes, bytearray))
        and isinstance(image_b_bytes, (bytes, bytearray))
        and len(image_a_bytes) > 0
        and len(image_b_bytes) > 0
    ):
        _, types = _import_genai()
        if types is not None and hasattr(types, "Part"):
            contents.append("Design A image:")
            contents.append(types.Part.from_bytes(data=bytes(image_a_bytes), mime_type="image/png"))
            contents.append("Design B image:")
            contents.append(types.Part.from_bytes(data=bytes(image_b_bytes), mime_type="image/png"))
        else:
            contents.append({"role": "image_a", "bytes_len": len(image_a_bytes)})
            contents.append({"role": "image_b", "bytes_len": len(image_b_bytes)})
        multimodal = True
    return contents, multimodal


def interpret(
    comparison,
    question: str = "Explain this comparison",
    *,
    image_a_bytes: bytes | None = None,
    image_b_bytes: bytes | None = None,
    image_consent: bool = False,
    use_ai: bool = False,
    client: Any = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Run offline interpretation, or optional GenAI interpretation when explicitly enabled."""
    base = offline_interpret(comparison, question)

    should_use_ai = client is not None or (use_ai and genai_configured())
    if not should_use_ai:
        return base

    active_client = client if client is not None else _create_genai_client()
    if active_client is None:
        return base

    knowledge = relevant_knowledge(comparison, question=question, top_k=5)
    contents, multimodal = build_genai_contents(
        comparison,
        question,
        knowledge,
        image_a_bytes=image_a_bytes,
        image_b_bytes=image_b_bytes,
        image_consent=image_consent,
    )
    model_name = model or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)

    try:
        response = active_client.models.generate_content(
            model=model_name,
            contents=contents,
        )
        text = (getattr(response, "text", None) or "").strip()
        if not text:
            return base
        base["answer"] = text
        base["summary"] = text
        base["mode"] = "genai_multimodal" if multimodal else "genai_text"
        return base
    except Exception:
        return base


def _chunk_text(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p + (" " if i < len(parts) - 1 else "") for i, p in enumerate(parts) if p]


def stream_interpret(
    comparison,
    question: str = "Explain this comparison",
    *,
    image_a_bytes: bytes | None = None,
    image_b_bytes: bytes | None = None,
    image_consent: bool = False,
    use_ai: bool = False,
    client: Any = None,
    model: str | None = None,
) -> Iterator[dict[str, Any]]:
    """Yield structured streaming events ('meta', 'delta', 'done') for SSE."""
    base = offline_interpret(comparison, question)
    should_use_ai = client is not None or (use_ai and genai_configured())
    active_client = client if client is not None else (_create_genai_client() if should_use_ai else None)

    multimodal = False
    contents: list[Any] = []
    if active_client is not None:
        knowledge = relevant_knowledge(comparison, question=question, top_k=5)
        contents, multimodal = build_genai_contents(
            comparison,
            question,
            knowledge,
            image_a_bytes=image_a_bytes,
            image_b_bytes=image_b_bytes,
            image_consent=image_consent,
        )

    mode = ("genai_multimodal" if multimodal else "genai_text") if active_client is not None else "offline"
    yield {
        "event": "meta",
        "data": {
            "comparison_id": base["comparison_id"],
            "intent": base["intent"],
            "mode": mode,
            "verdict": base["verdict"],
            "citations": base["citations"],
        },
    }

    if active_client is not None:
        model_name = model or os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)
        collected: list[str] = []
        try:
            stream_fn = getattr(active_client.models, "generate_content_stream", None)
            if callable(stream_fn):
                for chunk in stream_fn(model=model_name, contents=contents):
                    piece = getattr(chunk, "text", None) or ""
                    if piece:
                        collected.append(piece)
                        yield {"event": "delta", "data": {"text": piece}}
            else:
                resp = active_client.models.generate_content(model=model_name, contents=contents)
                text = getattr(resp, "text", None) or ""
                for piece in _chunk_text(text):
                    collected.append(piece)
                    yield {"event": "delta", "data": {"text": piece}}
            full_text = "".join(collected).strip()
            if full_text:
                yield {"event": "done", "data": {"comparison_id": base["comparison_id"], "mode": mode, "text": full_text}}
                return
        except Exception:
            pass

    for piece in _chunk_text(base["answer"]):
        yield {"event": "delta", "data": {"text": piece}}
    yield {
        "event": "done",
        "data": {
            "comparison_id": base["comparison_id"],
            "mode": "offline",
            "text": base["answer"],
        },
    }


def format_sse(event: dict[str, Any]) -> str:
    """Format an interpreter stream event as a Server-Sent Events frame."""
    return f"event: {event['event']}\ndata: {json.dumps(event['data'])}\n\n"
