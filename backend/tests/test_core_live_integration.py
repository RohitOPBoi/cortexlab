"""Real CPU adapter integration; all remote results are synthetic test doubles.

Skipped in the core-only worktree until the optional live adapter is integrated.
No Modal import, GPU definition, model download, or paid invocation is needed.
"""
import asyncio
from io import BytesIO
import sys
from threading import Event, get_ident
from types import SimpleNamespace

import httpx
import numpy as np
from PIL import Image
import pytest
from fastapi.testclient import TestClient

from backend.main import create_app

live = pytest.importorskip("backend.live")


@pytest.fixture(autouse=True)
def synthetic_live_environment(monkeypatch):
    for key, value in {
        "MOCK_GPU": "false", "LIVE_GPU_ENABLED": "true",
        "MODAL_TOKEN_ID": "synthetic-id", "MODAL_TOKEN_SECRET": "synthetic-secret",
        "CORTEX_LIVE_TOKEN": "synthetic-integration-token-000000000000",
    }.items():
        monkeypatch.setenv(key, value)


def uploads():
    def png(color):
        buffer = BytesIO()
        Image.new("RGB", (63, 35), color).save(buffer, format="PNG")
        return buffer.getvalue()
    return {"design_a": ("a.png", png("red"), "image/png"),
            "design_b": ("b.png", png("blue"), "image/png")}


def test_real_adapter_runs_off_event_loop_and_preserves_pair(monkeypatch):
    async def scenario():
        entered, release = Event(), Event()
        loop_thread = get_ident()
        calls = []

        def synthetic_transport(a, b):
            calls.append(get_ident())
            # Exercise actual PNG transport preparation, padding and A/B order.
            left, right = live.decode_image(a), live.decode_image(b)
            assert left.size == right.size == (64, 36)
            assert left.getpixel((0, 0)) == (255, 0, 0)
            assert right.getpixel((0, 0)) == (0, 0, 255)
            entered.set()
            assert release.wait(timeout=5)
            return np.full(live.VERTICES, -2.), np.full(live.VERTICES, 6.)

        monkeypatch.setattr(live, "_invoke", synthetic_transport)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app()),
                                     base_url="http://local") as client:
            first = asyncio.create_task(client.post("/compare", files=uploads(),
                                                   data={"mode": "live", "consent": "true"}))
            try:
                assert await asyncio.to_thread(entered.wait, 5)
                health = await asyncio.wait_for(client.get("/health"), timeout=2)
                assert health.status_code == 200
                second = await client.post("/compare", files=uploads(),
                                           data={"mode": "live", "consent": "true"})
                assert second.status_code == 429
            finally:
                release.set()
                response = await first
        assert calls and calls[0] != loop_thread
        assert response.status_code == 200
        result = response.json()
        assert result["provenance"] == "live_model"
        assert result["design_a"]["vertex_activations"] == [-2.] * live.VERTICES
        assert result["design_b"]["vertex_activations"] == [6.] * live.VERTICES
        assert result["difference"]["signed_vertex_deltas"] == [-1.] * live.VERTICES

    asyncio.run(scenario())


def test_real_adapter_timeout_cancels_and_retains_cached_comparison(monkeypatch):
    actions = []

    def get(timeout):
        assert 0 < timeout <= live.WAIT_SECONDS == 240
        raise TimeoutError("synthetic result-wait timeout")

    def spawn(a, b, token):
        actions.append("spawn")
        return SimpleNamespace(get=get, cancel=lambda: actions.append("cancel"))

    monkeypatch.setitem(sys.modules, "modal", SimpleNamespace(exception=SimpleNamespace(TimeoutError=TimeoutError), Function=SimpleNamespace(
        from_name=lambda *args: SimpleNamespace(spawn=spawn))))
    client = TestClient(create_app())
    previous = client.post("/compare", files=uploads()).json()["comparison_id"]
    failed = client.post("/compare", files=uploads(), data={"mode": "live", "consent": "true"})
    assert failed.status_code == 503
    assert actions == ["spawn", "cancel"]  # no resubmission or API preemption
    assert client.post("/explain", json={"comparison_id": previous}).status_code == 200
    assert live._slot.acquire(blocking=False)
    live._slot.release()


def test_real_adapter_credentials_and_request_consent_precede_transport(monkeypatch):
    monkeypatch.setattr(live, "_invoke", lambda *args: pytest.fail("Unexpected transport"))
    client = TestClient(create_app())
    assert client.post("/compare", files=uploads(), data={"mode": "live"}).status_code == 403
    monkeypatch.delenv("MODAL_TOKEN_SECRET")
    assert client.post("/compare", files=uploads(),
                       data={"mode": "live", "consent": "true"}).status_code == 503
    assert client.post("/compare", files=uploads()).json()["provenance"] == "synthetic_demo"
