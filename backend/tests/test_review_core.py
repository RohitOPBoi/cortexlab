"""Independent C7 evidence. All prediction inputs and remote outputs are synthetic."""
from io import BytesIO
import json
from pathlib import Path
import socket
import statistics
import sys
from time import perf_counter
from types import SimpleNamespace

import numpy as np
from PIL import Image
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend import live, modal_worker
from backend.core import build_comparison
from backend.main import create_app
from backend.models import CompareResponse, N_VERTICES

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(autouse=True)
def local_only(monkeypatch):
    """Never use inherited credentials or permit network connections in review tests."""
    monkeypatch.setenv("MOCK_GPU", "true")
    monkeypatch.setenv("LIVE_GPU_ENABLED", "false")
    monkeypatch.setenv("CORTEX_DEFINE_MODAL_APP", "false")
    for name in ("MODAL_TOKEN_ID", "MODAL_TOKEN_SECRET", "CORTEX_LIVE_TOKEN",
                 "TRIBE_CHECKPOINT_REVISION"):
        monkeypatch.delenv(name, raising=False)
    def forbidden(*args, **kwargs):
        pytest.fail("Review tests must not contact a provider or load a real model")
    # Windows asyncio uses a loopback socket pair for its internal wakeup pipe.
    for method in ("connect", "connect_ex"):
        original = getattr(socket.socket, method)
        def local_connect(sock, address, _original=original):
            if isinstance(address, tuple) and address[0] in ("127.0.0.1", "::1"):
                return _original(sock, address)
            forbidden()
        monkeypatch.setattr(socket.socket, method, local_connect)
    original_invoke = live._invoke
    monkeypatch.setattr(live, "_invoke", forbidden)
    monkeypatch.setattr(modal_worker, "_load_model", forbidden)
    return original_invoke


def png(color):
    output = BytesIO()
    Image.new("RGB", (32, 32), color).save(output, format="PNG")
    return output.getvalue()


def uploads(a=None):
    return {"design_a": ("a.png", png("red") if a is None else a, "image/png"),
            "design_b": ("b.png", png("blue"), "image/png")}


def mock_credentials(monkeypatch):
    for key, value in dict(MOCK_GPU="false", LIVE_GPU_ENABLED="true",
                           MODAL_TOKEN_ID="synthetic-id", MODAL_TOKEN_SECRET="synthetic-secret",
                           CORTEX_LIVE_TOKEN="synthetic-review-token-000000000000").items():
        monkeypatch.setenv(key, value)


def assert_scientific_consistency(payload):
    """Recompute invariants independently of backend normalization/region helpers."""
    a, b = payload["design_a"], payload["design_b"]
    raw_a, raw_b = np.array(a["vertex_activations"]), np.array(b["vertex_activations"])
    low, high = min(raw_a.min(), raw_b.min()), max(raw_a.max(), raw_b.max())
    assert payload["normalization"]["parameters"] == {"min": low, "max": high}
    expected_a = (raw_a-low)/(high-low) if high != low else np.zeros(N_VERTICES)
    expected_b = (raw_b-low)/(high-low) if high != low else np.zeros(N_VERTICES)
    np.testing.assert_allclose(a["display_activations"], expected_a, atol=1e-14)
    np.testing.assert_allclose(b["display_activations"], expected_b, atol=1e-14)
    np.testing.assert_allclose(payload["difference"]["signed_vertex_deltas"], expected_a-expected_b, atol=1e-14)
    mesh = json.loads((ROOT / "frontend/public/brain/mesh.json").read_text())
    mapped = set()
    expected_ids = set()
    for label, indices in mesh["regionMap"].items():
        assert not mapped.intersection(indices)
        mapped.update(indices)
        for hemisphere, start, end in (("L", 0, 10242), ("R", 10242, 20484)):
            selected = [i for i in indices if start <= i < end]
            if not selected:
                continue
            key = hemisphere + ":" + label
            expected_ids.add(key)
            means = []
            for design, expected in ((a, expected_a), (b, expected_b)):
                rows = [r for r in design["regions"] if r["id"] == key]
                assert len(rows) == 1
                assert rows[0]["hemisphere"] == hemisphere and rows[0]["label"] == label
                mean = expected[selected].mean()
                assert rows[0]["mean"] == pytest.approx(mean, abs=1e-14)
                means.append(mean)
            assert payload["difference"]["signed_region_deltas"][key] == pytest.approx(means[0]-means[1], abs=1e-14)
    assert len(mapped) == 18715 and len(expected_ids) == 148
    assert set(payload["difference"]["signed_region_deltas"]) == expected_ids
    for design in (a, b):
        assert len(design["regions"]) == len(expected_ids)
        for signal, fragments in {"focus": ("front", "pariet"), "reward": ("orbital", "cingul"),
                                  "emotional_pull": ("insula", "temporal"),
                                  "processing_demand": ("occipital", "pariet")}.items():
            selected = [r["mean"] for r in design["regions"] if any(f in r["label"].lower() for f in fragments)]
            assert design["composite_signals"][signal] == pytest.approx(sum(selected)/len(selected))
    for signal, delta in payload["difference"]["composite_deltas"].items():
        assert delta == pytest.approx(a["composite_signals"][signal]-b["composite_signals"][signal])
    assert payload["interpretation"]["preferred_design"] == "INCONCLUSIVE"


@pytest.mark.parametrize("name", ["landing", "portrait", "infographic", "interface"])
def test_review_checked_in_presets_independent_math(name):
    payload = json.loads((ROOT / f"frontend/public/presets/{name}/comparison.json").read_text())
    CompareResponse.model_validate(payload)
    assert_scientific_consistency(payload)
    assert payload["provenance"] == "synthetic_demo"
    assert "Synthetic" in payload["interpretation"]["summary"]
    assert any("synthetic illustration" in line for line in payload["interpretation"]["limitations"])
    from backend.core import synthetic_raw
    for side in ("a", "b"):
        design = payload[f"design_{side}"]
        with Image.open(ROOT / "frontend/public" / design["image_reference"].lstrip("/")) as image:
            np.testing.assert_allclose(design["vertex_activations"], synthetic_raw(image))
            assert design["image_metrics"]["brightness"] == pytest.approx(
                np.asarray(image.convert("L")).mean()/255, abs=0.002)
    assert 0 < payload["visual_similarity"] < 1


@pytest.mark.parametrize("name", ["landing", "portrait", "infographic", "interface"])
def test_review_preset_image_references_resolve(name):
    payload = json.loads((ROOT / f"frontend/public/presets/{name}/comparison.json").read_text())
    for side in ("a", "b"):
        ref = payload[f"design_{side}"]["image_reference"]
        with Image.open(ROOT / "frontend/public" / ref.lstrip("/")) as image:
            image.verify()


def test_review_unmapped_vertices_excluded_from_regions():
    mesh = json.loads((ROOT / "frontend/public/brain/mesh.json").read_text())
    mapped = {i for indices in mesh["regionMap"].values() for i in indices}
    raw = np.array([0. if i in mapped else 1. for i in range(N_VERTICES)])
    result = build_comparison(raw, np.zeros(N_VERTICES)).model_dump()
    assert any(result["difference"]["signed_vertex_deltas"])
    assert all(r["mean"] == 0 for r in result["design_a"]["regions"])
    assert_scientific_consistency(result)


def test_review_api_to_mock_remote_full_local_pipeline(monkeypatch, local_only):
    mock_credentials(monkeypatch)
    # Preserve the real RPC wrapper; replace only the Modal SDK with an in-process double.
    monkeypatch.setattr(live, "_invoke", local_only)
    paths, submissions = [], []
    def predict(*, events, verbose):
        path = Path(events.iloc[0].filepath)
        assert path.is_file() and not verbose
        paths.append(path)
        offset = -2. if len(paths) == 1 else 4.
        return np.stack([np.full(N_VERTICES, offset), np.full(N_VERTICES, offset+2)]), [object(), object()]
    model = SimpleNamespace(data=SimpleNamespace(video_feature=SimpleNamespace(clip_duration=4), TR=1), predict=predict)
    monkeypatch.setattr(modal_worker, "_load_model", lambda cache_folder: model)
    monkeypatch.setitem(sys.modules, "neuralset.events.utils", SimpleNamespace(standardize_events=lambda frame: frame))
    def spawn(a, b, token):
        submissions.append((len(a), len(b)))
        result = modal_worker.predict_pair_remote(a, b, token)
        def get(timeout):
            assert 0 < timeout <= 240
            return result
        return SimpleNamespace(get=get)
    def from_name(app, function):
        assert (app, function) == ("cortex-live", "predict_pair_remote")
        return SimpleNamespace(spawn=spawn)
    monkeypatch.setitem(sys.modules, "modal", SimpleNamespace(exception=SimpleNamespace(TimeoutError=TimeoutError), Function=SimpleNamespace(from_name=from_name)))
    with TestClient(create_app()) as client:
        response = client.post("/compare", files=uploads(), data={"mode": "live", "consent": "true"})
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["provenance"] == "live_model"  # Synthetic double in a tested live code path.
        assert payload["design_a"]["vertex_activations"] == [-1.] * N_VERTICES
        assert payload["design_b"]["vertex_activations"] == [5.] * N_VERTICES
        assert_scientific_consistency(payload)
        assert client.post("/explain", json={"comparison_id": payload["comparison_id"]}).status_code == 200
    assert len(submissions) == 1 and len(paths) == 2
    assert all(not path.parent.exists() for path in paths)


@pytest.mark.parametrize("consent,status", [("false", 403), ("invalid", 422), ("true", 422)])
def test_review_rejected_requests_never_submit(monkeypatch, consent, status):
    mock_credentials(monkeypatch)
    with TestClient(create_app()) as client:
        response = client.post("/compare", files=uploads(b"ordinary invalid image"),
                               data={"mode": "live", "consent": consent})
        assert response.status_code == status


def test_review_mock_api_timing(capsys):
    with TestClient(create_app(mock_gpu=True, live_enabled=False)) as client:
        durations = []
        for _ in range(11):
            start = perf_counter()
            response = client.post("/compare", files=uploads())
            durations.append((perf_counter()-start)*1000)
            assert response.status_code == 200
        body = {"comparison_id": response.json()["comparison_id"], "question": "Explain the difference"}
        start = perf_counter()
        assert client.post("/explain", json=body).status_code == 200
        explain_ms = (perf_counter()-start)*1000
    with capsys.disabled():
        print(f"\nC7 synthetic TestClient timing: first={durations[0]:.2f} ms; warm n=10 "
              f"median={statistics.median(durations[1:]):.2f} ms; max={max(durations[1:]):.2f} ms; "
              f"explain={explain_ms:.2f} ms; response={len(response.content)} bytes")


def test_review_short_shared_token_rejected_before_submission(monkeypatch):
    mock_credentials(monkeypatch)
    monkeypatch.setenv("CORTEX_LIVE_TOKEN", "short")
    calls = []
    def remote(*args):
        calls.append(1)
        raise live.LiveError("Unauthorized live invocation")
    monkeypatch.setattr(live, "_invoke", remote)
    with pytest.raises(live.LiveError):
        live.predict_pair(Image.new("RGB", (2, 2)), Image.new("RGB", (2, 2)))
    assert calls == []


@pytest.mark.parametrize("corruption", ["delta", "range", "regions", "display"])
def test_review_schema_rejects_scientifically_inconsistent_payload(corruption):
    data = json.loads((ROOT / "frontend/public/presets/landing/comparison.json").read_text())
    if corruption == "delta":
        data["difference"]["signed_vertex_deltas"][0] = .987654321
    elif corruption == "range":
        data["normalization"]["parameters"] = {"min": 10., "max": -10.}
    elif corruption == "regions":
        data["design_a"]["regions"] = []
    else:
        data["design_a"]["display_activations"][0] = .987654321
    with pytest.raises(ValidationError):
        CompareResponse.model_validate(data)
