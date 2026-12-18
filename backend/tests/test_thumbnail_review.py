"""Controlled image checks. No engagement labels are inferred here."""
from PIL import ImageEnhance, ImageFilter
import pytest
from fastapi.testclient import TestClient

from backend.images import decode_image
from backend.main import create_app
from backend.science import ROOT
from backend.thumbnails import review


def sample(name):
    return decode_image((ROOT / "frontend/public/presets" / name / "a.png").read_bytes())


@pytest.mark.parametrize("subject,other,title", [
    ("portrait", "infographic", "Surviving alone in the mountains"),
    ("infographic", "interface", "Saturn and its rings"),
    ("landing", "portrait", "A purple handheld game console"),
    ("interface", "landing", "A cassette tape"),
])
def test_subject_and_quality(subject, other, title):
    a, b = sample(subject), sample(other)
    result = review(a, b, title, use_channel=False)
    assert result.metrics[-1].label == "Title fit"
    assert result.metrics[-1].a > result.metrics[-1].b
    assert result.pick == "A"
    reverse = review(b, a, title, use_channel=False)
    assert reverse.pick == "B"
    assert (result.score_a, result.score_b) == (reverse.score_b, reverse.score_a)
    for damaged in (a.filter(ImageFilter.GaussianBlur(15)), ImageEnhance.Contrast(a).enhance(.25)):
        assert review(a, damaged, use_channel=False).pick == "A"


def test_identical_and_small_images():
    a = sample("landing")
    assert review(a, a).pick == "TIE"
    result = review(a.resize((150, 100)), a, use_channel=False)
    assert result.pick == "B"
    assert any("16:9" in tip for tip in result.suggestions)
    assert any("larger" in tip for tip in result.suggestions)


def test_local_model():
    import onnxruntime as ort
    expected = "DmlExecutionProvider" if "DmlExecutionProvider" in ort.get_available_providers() else "CPUExecutionProvider"
    client = TestClient(create_app())
    health = client.get("/health").json()
    assert health["local_gpu"]["directml_available"] is (expected == "DmlExecutionProvider")
    assert health["local_gpu"]["provider"] == expected
    warm = client.post("/warmup").json()
    assert warm["ready"] is True
    assert warm["provider"] == expected
    assert warm["providers"] == {
        "squeezenet": expected,
        "clip_vision": expected,
        "clip_text": "CPUExecutionProvider",
    }
    assert client.post("/compare", data={"video_title": "x" * 201},
                       files={"design_a": b"a", "design_b": b"b"}).status_code == 422
