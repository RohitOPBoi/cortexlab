"""Tests for cortical interpretation, knowledge citations, intents, streaming, and optional GenAI."""
from io import BytesIO
import json
from types import SimpleNamespace
import numpy as np
from PIL import Image
import pytest
from fastapi.testclient import TestClient

from backend import interpreter, neuro_knowledge
from backend.core import build_comparison, preset
from backend.main import create_app
from backend.models import N_VERTICES


def _png_bytes(color="red", size=(8, 8)) -> bytes:
    buf = BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(autouse=True)
def clear_ai_env(monkeypatch):
    for key in ("GENAI_ENABLED", "GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_MODEL"):
        monkeypatch.delenv(key, raising=False)


def test_structured_verdict_synthetic_and_live():
    synth = preset("landing")
    verdict = interpreter.evaluate_verdict(synth)
    assert verdict["preferred_design"] == "INCONCLUSIVE"
    assert "Synthetic demonstration" in verdict["summary"]
    assert "no empirical confidence" in verdict["confidence_qualifier"]
    assert len(verdict["top_regions"]) == 5
    assert len(verdict["citations"]) >= 2

    # Live model with clear directional difference (A > B)
    a = np.ones(N_VERTICES, dtype=float)
    b = np.zeros(N_VERTICES, dtype=float)
    live_comp = build_comparison(a, b, provenance="live_model")
    live_verdict = interpreter.evaluate_verdict(live_comp)
    assert live_verdict["preferred_design"] == "A"
    assert "not measured human evidence" in live_verdict["confidence_qualifier"]

    # Swapped polarity yields B
    swapped_comp = build_comparison(b, a, provenance="live_model")
    assert interpreter.evaluate_verdict(swapped_comp)["preferred_design"] == "B"

    # Equal arrays yield INCONCLUSIVE even for live_model
    equal_comp = build_comparison(a, a, provenance="live_model")
    assert interpreter.evaluate_verdict(equal_comp)["preferred_design"] == "INCONCLUSIVE"


def test_neuro_knowledge_citations_and_caveats():
    comp = preset("portrait")
    knowledge = neuro_knowledge.relevant_knowledge(comp, "Which regions and focus signals differ?", top_k=4)
    assert len(knowledge["top_regions"]) == 4
    assert all(r["id"].startswith(("L:", "R:")) for r in knowledge["top_regions"])
    dois = {c["doi"] for c in knowledge["citations"]}
    assert "10.1016/j.neuroimage.2010.06.010" in dois  # Destrieux et al. (2010)
    assert any("subcortical" in c.lower() for c in knowledge["caveats"])
    assert "Left hemisphere" in neuro_knowledge.describe_region("L:G_cuneus")
    assert "Right hemisphere" in neuro_knowledge.describe_region("R:S_unknown_custom")


@pytest.mark.parametrize(
    "question,expected_intent,expected_fragment",
    [
        ("Which design is better or preferred?", "verdict_and_preference", "No winner is established"),
        ("How does joint min/max normalization work for A minus B?", "normalization_and_scale", "joint min/max"),
        ("Which cortical gyrus or hemisphere region changed most?", "regional_anatomy", "Destrieux"),
        ("Break down the focus and reward composite signals.", "composite_signals", "processing_demand"),
        ("What are the scientific limitations and subcortical caveats?", "methodology_and_limitations", "fsaverage5"),
        ("What A/B test or design experiment should we run next?", "design_recommendations", "hypothesis"),
        ("Explain this comparison", "overview", "normalized scale"),
    ],
)
def test_six_followup_intents_and_overview(question, expected_intent, expected_fragment):
    comp = preset("interface")
    assert interpreter.classify_intent(question) == expected_intent
    result = interpreter.offline_interpret(comp, question)
    assert result["intent"] == expected_intent
    assert result["mode"] == "offline"
    assert expected_fragment.lower() in result["answer"].lower()
    assert result["summary"] == result["answer"]


def test_genai_gating_and_no_unconsented_images(monkeypatch):
    # Without GENAI_ENABLED=true, even having GEMINI_API_KEY must stay disabled
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-used")
    assert interpreter.genai_configured() is False

    comp = preset("landing")
    knowledge = neuro_knowledge.relevant_knowledge(comp)
    img_a, img_b = _png_bytes("red"), _png_bytes("blue")

    # Consent=False -> no image parts attached
    contents, multimodal = interpreter.build_genai_contents(
        comp, "Compare these", knowledge,
        image_a_bytes=img_a, image_b_bytes=img_b, image_consent=False,
    )
    assert multimodal is False
    assert len(contents) == 1

    # Partial image bytes with consent=True -> still no multimodal attachment
    contents_partial, multimodal_partial = interpreter.build_genai_contents(
        comp, "Compare these", knowledge,
        image_a_bytes=img_a, image_b_bytes=None, image_consent=True,
    )
    assert multimodal_partial is False
    assert len(contents_partial) == 1

    # Paired image bytes + consent=True -> multimodal attached
    contents_mm, multimodal_mm = interpreter.build_genai_contents(
        comp, "Compare these", knowledge,
        image_a_bytes=img_a, image_b_bytes=img_b, image_consent=True,
    )
    assert multimodal_mm is True
    assert len(contents_mm) > 1


def test_genai_injected_client_and_fallback():
    comp = preset("landing")
    recorded = []

    class FakeModels:
        def generate_content(self, *, model, contents):
            recorded.append((model, len(contents)))
            return SimpleNamespace(text="Grounded synthetic hypothesis response.")

        def generate_content_stream(self, *, model, contents):
            recorded.append((model, len(contents)))
            yield SimpleNamespace(text="Grounded ")
            yield SimpleNamespace(text="stream response.")

    fake_client = SimpleNamespace(models=FakeModels())

    # Text-only GenAI
    res_text = interpreter.interpret(comp, "Explain this", use_ai=True, client=fake_client)
    assert res_text["mode"] == "genai_text"
    assert res_text["answer"] == "Grounded synthetic hypothesis response."
    assert recorded[-1][1] == 1

    # Multimodal GenAI with paired consented images
    res_mm = interpreter.interpret(
        comp,
        "Explain this",
        image_a_bytes=_png_bytes("red"),
        image_b_bytes=_png_bytes("blue"),
        image_consent=True,
        use_ai=True,
        client=fake_client,
    )
    assert res_mm["mode"] == "genai_multimodal"
    assert recorded[-1][1] > 1

    # Streaming with fake client
    events = list(interpreter.stream_interpret(comp, "Explain this", use_ai=True, client=fake_client))
    assert events[0]["event"] == "meta"
    assert [e["data"]["text"] for e in events if e["event"] == "delta"] == ["Grounded ", "stream response."]
    assert events[-1]["event"] == "done"
    assert events[-1]["data"]["text"] == "Grounded stream response."

    # Failing client falls back cleanly to offline
    class BrokenModels:
        def generate_content(self, **_):
            raise RuntimeError("offline test failure")

        def generate_content_stream(self, **_):
            raise RuntimeError("offline stream failure")

    broken_client = SimpleNamespace(models=BrokenModels())
    fallback = interpreter.interpret(comp, "Explain this", use_ai=True, client=broken_client)
    assert fallback["mode"] == "offline"
    assert "Synthetic demonstration" in fallback["answer"]

    stream_fallback = list(interpreter.stream_interpret(comp, "Explain this", use_ai=True, client=broken_client))
    assert stream_fallback[-1]["event"] == "done"
    assert stream_fallback[-1]["data"]["mode"] == "offline"


def test_offline_works_when_genai_sdk_missing(monkeypatch):
    monkeypatch.setattr(interpreter, "_import_genai", lambda: (None, None))
    assert interpreter.genai_available() is False
    assert interpreter.genai_configured() is False
    res = interpreter.interpret(preset("landing"), "Explain this", use_ai=True)
    assert res["mode"] == "offline"


def test_endpoints_streaming_and_image_consent_cache():
    client = TestClient(create_app(mock_gpu=True, live_enabled=False))

    # Upload without image_consent -> image_cache stays empty
    files = {
        "design_a": ("a.png", _png_bytes("red"), "image/png"),
        "design_b": ("b.png", _png_bytes("blue"), "image/png"),
    }
    r1 = client.post("/compare", files=files)
    assert r1.status_code == 200
    cid1 = r1.json()["comparison_id"]
    assert client.app.state.image_cache.get(cid1) == (None, None)

    # Upload with image_consent=true -> image_cache stores paired bytes
    r2 = client.post("/compare", files=files, data={"image_consent": "true"})
    assert r2.status_code == 200
    cid2 = r2.json()["comparison_id"]
    cached_a, cached_b = client.app.state.image_cache.get(cid2)
    assert cached_a is not None and cached_b is not None

    # /explain and /chat preserve studio contract + include structured fields
    explain_res = client.post("/explain", json={"comparison_id": cid2, "question": "Which region changed most?"})
    assert explain_res.status_code == 200
    ej = explain_res.json()
    assert ej["comparison_id"] == cid2
    assert ej["intent"] == "regional_anatomy"
    assert ej["mode"] == "offline"
    assert "summary" in ej and "citations" in ej and "verdict" in ej

    chat_res = client.post("/chat", json={"comparison_id": cid2, "question": "Which design is better?"})
    assert chat_res.status_code == 200
    cj = chat_res.json()
    assert cj["intent"] == "verdict_and_preference"
    assert "No winner" in cj["answer"]

    # Streaming endpoints (/chat/stream, /explain/stream, and stream=true)
    stream_res = client.post("/chat/stream", json={"comparison_id": cid2, "question": "Explain normalization"})
    assert stream_res.status_code == 200
    assert "text/event-stream" in stream_res.headers["content-type"]
    assert "event: meta" in stream_res.text
    assert "event: delta" in stream_res.text
    assert "event: done" in stream_res.text

    explain_stream = client.post("/explain", json={"comparison_id": cid2, "stream": True})
    assert explain_stream.status_code == 200
    assert "event: done" in explain_stream.text

    # Missing comparison returns 404 before streaming
    assert client.post("/chat/stream", json={"comparison_id": "missing"}).status_code == 404
    assert client.post("/explain/stream", json={"comparison_id": "missing"}).status_code == 404

    # /health reports streaming and AI capability flags
    caps = client.get("/health").json()["capabilities"]
    assert caps["streaming_explanations"] is True
    assert caps["ai_interpretation"] is False
