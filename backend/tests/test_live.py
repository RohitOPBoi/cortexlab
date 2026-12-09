"""All model/Modal outputs in this suite are synthetic test doubles."""
import sys
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from backend import live, modal_worker as worker


@pytest.fixture(autouse=True)
def disabled(monkeypatch):
    for key in ("MOCK_GPU", "LIVE_GPU_ENABLED", "CORTEX_LIVE_TOKEN",
                "MODAL_TOKEN_ID", "MODAL_TOKEN_SECRET", "TRIBE_CHECKPOINT_REVISION"):
        monkeypatch.delenv(key, raising=False)


def enable(monkeypatch):
    for key, value in dict(MOCK_GPU="false", LIVE_GPU_ENABLED="true",
                           MODAL_TOKEN_ID="synthetic-id", MODAL_TOKEN_SECRET="synthetic-secret",
                           CORTEX_LIVE_TOKEN="synthetic-test-token-0000000000000000").items():
        monkeypatch.setenv(key, value)


def picture():
    return Image.new("RGB", (63, 35), (220, 20, 40))


@pytest.mark.parametrize("mock,enabled", [(None, None), ("true", "true"),
                                          ("false", "false"), ("garbage", "true")])
def test_disabled_before_transport(monkeypatch, mock, enabled):
    if mock is not None:
        monkeypatch.setenv("MOCK_GPU", mock)
    if enabled is not None:
        monkeypatch.setenv("LIVE_GPU_ENABLED", enabled)
    monkeypatch.setattr(live, "_invoke", lambda *_: pytest.fail("Unexpected network"))
    with pytest.raises(live.LiveError, match="disabled"):
        live.predict_pair(picture(), picture())


def test_missing_auth(monkeypatch):
    enable(monkeypatch)
    monkeypatch.delenv("MODAL_TOKEN_SECRET")
    with pytest.raises(live.LiveError, match="credential"):
        live.predict_pair(picture(), picture())


def test_pair_preserves_raw_and_order(monkeypatch):
    enable(monkeypatch)
    a = np.arange(live.VERTICES, dtype=float) - 500
    b = -a
    calls = []
    def invoke(left, right):
        calls.append((live.decode_image(left).size, live.decode_image(right).size))
        return a, b
    monkeypatch.setattr(live, "_invoke", invoke)
    actual = live.predict_pair(picture(), picture())
    assert isinstance(actual, tuple)
    np.testing.assert_array_equal(actual[0], a)
    np.testing.assert_array_equal(actual[1], b)
    assert not np.shares_memory(actual[0], a)
    assert calls == [((64, 36), (64, 36))]


@pytest.mark.parametrize("bad", [np.zeros(10), np.zeros((1, live.VERTICES)),
                                  np.full(live.VERTICES, np.nan),
                                  np.full(live.VERTICES, np.inf),
                                  np.full(live.VERTICES, "1")])
def test_reject_invalid_raw(bad):
    with pytest.raises(live.LiveError):
        live.validate_raw(bad)


def test_busy_and_release_on_failure(monkeypatch):
    enable(monkeypatch)
    live._slot.acquire()
    try:
        with pytest.raises(live.LiveError, match="busy"):
            live.predict_pair(picture(), picture())
    finally:
        live._slot.release()
    calls = []
    def fail(*_):
        calls.append(1)
        raise RuntimeError("synthetic failure")
    monkeypatch.setattr(live, "_invoke", fail)
    for _ in range(2):
        with pytest.raises(RuntimeError, match="synthetic failure"):
            live.predict_pair(picture(), picture())
    assert len(calls) == 2  # no automatic retries


def test_timeout_cancels_without_resubmission(monkeypatch):
    enable(monkeypatch)
    calls = []
    def get(timeout):
        assert 0 < timeout <= 240
        raise TimeoutError()
    call = SimpleNamespace(get=get, cancel=lambda: calls.append("cancel"))
    def spawn(*args):
        calls.append("spawn")
        return call
    monkeypatch.setitem(sys.modules, "modal", SimpleNamespace(exception=SimpleNamespace(TimeoutError=TimeoutError), Function=SimpleNamespace(
        from_name=lambda *args: SimpleNamespace(spawn=spawn))))
    with pytest.raises(live.LiveError, match="timed out"):
        live._invoke(b"a", b"b")
    assert calls == ["spawn", "cancel"]


@pytest.mark.parametrize("size", [(63, 35), (1, 1), (1024, 64)])
def test_real_mp4_roundtrip(tmp_path, size):
    import cv2
    image = Image.new("RGB", size, (220, 20, 40))
    path = tmp_path / "test.mp4"
    live.image_to_video(image, path)
    capture = cv2.VideoCapture(str(path))
    try:
        assert capture.get(cv2.CAP_PROP_FRAME_COUNT) == 192
        assert capture.get(cv2.CAP_PROP_FPS) == 24
        ok, bgr = capture.read()
        assert ok
        if min(size) > 1:
            assert bgr[0, 0, 2] > bgr[0, 0, 0]  # RGB/BGR not reversed
    finally:
        capture.release()


def test_failed_encoder(tmp_path, monkeypatch):
    import cv2
    released = []
    monkeypatch.setattr(cv2, "VideoWriter", lambda *_: SimpleNamespace(
        isOpened=lambda: False, release=lambda: released.append(True)))
    with pytest.raises(live.LiveError, match="encoder"):
        live.image_to_video(picture(), tmp_path / "bad.mp4")
    assert released == [True]


@pytest.mark.parametrize("payload", [b"", b"not an image", b"x" * (live.MAX_BYTES + 1)],
                         ids=["empty", "invalid", "oversize"])
def test_bad_payload(payload):
    with pytest.raises((ValueError, OSError)):
        live.decode_image(payload)


def test_remote_guards_before_model(monkeypatch):
    monkeypatch.setattr(worker, "_load_model", lambda *_: pytest.fail("Unexpected model load"))
    with pytest.raises(live.LiveError, match="disabled"):
        worker.predict_pair_remote(b"", b"", "")
    enable(monkeypatch)
    with pytest.raises(live.LiveError, match="Unauthorized"):
        worker.predict_pair_remote(b"", b"", "wrong")


@pytest.mark.parametrize("invalid", [False, True])
def test_supported_events_api_reduction_and_cleanup(monkeypatch, invalid):
    monkeypatch.setitem(sys.modules, "neuralset.events.utils",
                        SimpleNamespace(standardize_events=lambda df: df))
    paths = []
    def predict(*, events, verbose):
        event = events.iloc[0]
        paths.append(Path(event.filepath))
        assert paths[-1].exists()
        assert event.type == "Video" and event.duration == 8
        assert not verbose
        values = np.stack([np.full(live.VERTICES, -2.), np.full(live.VERTICES, 6.)])
        if invalid:
            values[1, 0] = np.nan
        return values, [object(), object()]
    model = SimpleNamespace(data=SimpleNamespace(video_feature=SimpleNamespace(clip_duration=4), TR=1),
                            predict=predict)
    if invalid:
        with pytest.raises(live.LiveError, match="per-segment"):
            worker.predict_image(picture(), model)
    else:
        np.testing.assert_array_equal(worker.predict_image(picture(), model), np.full(live.VERTICES, 2.))
    assert len(paths) == 1 and not paths[0].parent.exists()


def test_worker_limits_and_import_safety():
    assert worker.app is None
    assert worker.WORKER_OPTIONS == dict(gpu="T4", timeout=180, startup_timeout=180,
        min_containers=0, buffer_containers=0, max_containers=1, scaledown_window=2, retries=0)


@pytest.mark.parametrize("bad", [None, [], [np.zeros(live.VERTICES)]])
def test_invalid_pair_response(monkeypatch, bad):
    enable(monkeypatch)
    monkeypatch.setattr(live, "_invoke", lambda *_: bad)
    with pytest.raises(live.LiveError, match="pair response"):
        live.predict_pair(picture(), picture())


def test_remote_sequence(monkeypatch):
    enable(monkeypatch)
    sentinel = object()
    monkeypatch.setattr(worker, "_load_model", lambda *_: sentinel)
    colors = []
    def predict(image, model):
        assert model is sentinel
        colors.append(image.getpixel((0, 0)))
        return np.full(live.VERTICES, len(colors))
    monkeypatch.setattr(worker, "predict_image", predict)
    a, b = worker.predict_pair_remote(live.encode_image(picture()),
        live.encode_image(Image.new("RGB", (32, 32), "blue")),
        "synthetic-test-token-0000000000000000")
    assert colors == [(220, 20, 40), (0, 0, 255)]
    assert a[0] == 1 and b[0] == 2


def test_checkpoint_pin_required():
    with pytest.raises(live.LiveError, match="immutable"):
        worker._load_model("unused-synthetic-cache")


def test_temporal_config_rejected(monkeypatch):
    monkeypatch.setitem(sys.modules, "neuralset.events.utils",
                        SimpleNamespace(standardize_events=lambda df: df))
    model = SimpleNamespace(data=SimpleNamespace(video_feature=SimpleNamespace(clip_duration=16), TR=1))
    with pytest.raises(live.LiveError, match="temporal"):
        worker.predict_image(picture(), model)


def fake_modal(monkeypatch, spawn):
    import modal
    monkeypatch.setitem(sys.modules, "modal", SimpleNamespace(
        exception=modal.exception, Function=SimpleNamespace(
            from_name=lambda *_: SimpleNamespace(spawn=spawn))))


@pytest.mark.parametrize("sdk_timeout", [False, True])
def test_timeout_preserved_when_cancel_fails(monkeypatch, sdk_timeout):
    import modal
    enable(monkeypatch)
    error = modal.exception.FunctionTimeoutError("synthetic") if sdk_timeout else TimeoutError("synthetic")
    def get(**_):
        raise error
    def cancel():
        raise ConnectionError("synthetic cancellation failure")
    fake_modal(monkeypatch, lambda *_: SimpleNamespace(get=get, cancel=cancel))
    with pytest.raises(live.LiveError, match="timed out; cancellation unconfirmed") as caught:
        live._invoke(b"a", b"b")
    assert caught.value.__cause__ is error


@pytest.mark.parametrize("blocked_stage", ["spawn", "get", "cancel"])
def test_rpc_deadline_and_background_admission(monkeypatch, blocked_stage):
    enable(monkeypatch)
    monkeypatch.setattr(live, "WAIT_SECONDS", .04)
    monkeypatch.setattr(live, "CANCEL_SECONDS", .02)
    release, finished = threading.Event(), threading.Event()
    calls = []
    def cancel():
        calls.append("cancel")
        if blocked_stage == "cancel":
            release.wait(2)
        finished.set()
    def get(**_):
        calls.append("get")
        if blocked_stage == "get":
            release.wait(2)
        raise TimeoutError("synthetic")
    def spawn(*_):
        calls.append("spawn")
        if blocked_stage == "spawn":
            release.wait(2)
        return SimpleNamespace(get=get, cancel=cancel)
    fake_modal(monkeypatch, spawn)
    start = time.monotonic()
    try:
        with pytest.raises(live.LiveError, match="timed out"):
            live._invoke(b"a", b"b")
        assert time.monotonic() - start < .5
        with pytest.raises(live.LiveError, match="transport busy"):
            live._invoke(b"a", b"b")
        assert calls.count("spawn") == 1
    finally:
        release.set()
        assert finished.wait(1)
        # Wait for the transport's finally block, avoiding test-to-test races.
        assert live._transport_slot.acquire(timeout=1)
        live._transport_slot.release()
    assert calls.count("cancel") == 1
    if blocked_stage == "spawn":
        assert "get" not in calls  # late submission is cancelled, not awaited


@pytest.mark.parametrize("failure", [None, "load", "a", "b"])
def test_request_cache_cleanup_and_isolation(monkeypatch, failure):
    enable(monkeypatch)
    folders = []
    def load(folder):
        path = Path(folder)
        folders.append(path)
        (path / "synthetic-feature.bin").write_bytes(b"synthetic")
        if failure == "load":
            raise RuntimeError("synthetic failure")
        return path
    count = 0
    def predict(image, folder):
        nonlocal count
        count += 1
        assert (folder / "synthetic-feature.bin").exists()
        if failure == ("a" if count % 2 else "b"):
            raise RuntimeError("synthetic failure")
        return np.zeros(live.VERTICES)
    monkeypatch.setattr(worker, "_load_model", load)
    monkeypatch.setattr(worker, "predict_image", predict)
    for _ in range(2):
        count = 0
        def invoke():
            return worker.predict_pair_remote(live.encode_image(picture()), live.encode_image(picture()),
                "synthetic-test-token-0000000000000000")
        if failure:
            with pytest.raises(RuntimeError, match="synthetic failure"):
                invoke()
        else:
            invoke()
        assert not folders[-1].exists()
    assert folders[0] != folders[1]


def test_loader_routes_feature_caches(monkeypatch, tmp_path):
    monkeypatch.setenv("TRIBE_CHECKPOINT_REVISION", "a" * 40)
    monkeypatch.setitem(sys.modules, "huggingface_hub", SimpleNamespace(
        snapshot_download=lambda *a, **kw: "synthetic-checkpoint"))
    captured = {}
    def load(*args, **kwargs):
        captured.update(kwargs)
        return object()
    monkeypatch.setitem(sys.modules, "tribev2", SimpleNamespace(
        TribeModel=SimpleNamespace(from_pretrained=load)))
    worker._load_model(str(tmp_path))
    assert captured["cache_folder"] == str(tmp_path)
    assert captured["config_update"] == {"data.image_feature.infra.folder": str(tmp_path)}
