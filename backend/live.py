"""Opt-in, synchronous live adapter. Importing this module never contacts Modal."""
from __future__ import annotations

import io
import os
import threading
import time
from pathlib import Path

import numpy as np
from PIL import Image

VERTICES = 20484
FPS = 24
DURATION = 8
MAX_PIXELS = 16_000_000
MAX_BYTES = 2_000_000
WAIT_SECONDS = 240
CANCEL_SECONDS = 5
_slot = threading.BoundedSemaphore(1)
_transport_slot = threading.BoundedSemaphore(1)


class LiveError(RuntimeError):
    """A live request failed; callers must retain the previous comparison."""


def require_live() -> None:
    if (os.getenv("MOCK_GPU", "true").lower() != "false"
            or os.getenv("LIVE_GPU_ENABLED", "false").lower() != "true"):
        raise LiveError("Live inference is disabled")


def prepare_image(image: Image.Image) -> Image.Image:
    if not isinstance(image, Image.Image):
        raise ValueError("Expected a decoded PIL image")
    w, h = image.size
    if min(w, h) < 1 or w * h > MAX_PIXELS:
        raise ValueError("Image dimensions exceed limits")
    result = image.convert("RGB")
    result.thumbnail((512, 512), Image.Resampling.LANCZOS)
    w, h = result.size
    # MPEG encoders need even dimensions; preserve all content by padding.
    return Image.fromarray(np.pad(np.asarray(result),
        ((0, h % 2), (0, w % 2), (0, 0)), mode="edge"))


def encode_image(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    prepare_image(image).save(buf, format="PNG")
    return buf.getvalue()


def decode_image(payload: bytes) -> Image.Image:
    if not isinstance(payload, bytes) or not 0 < len(payload) <= MAX_BYTES:
        raise ValueError("Invalid image payload")
    with Image.open(io.BytesIO(payload)) as image:
        if image.format != "PNG" or max(image.size) > 512:
            raise ValueError("Expected bounded PNG")
        return prepare_image(image)


def image_to_video(image: Image.Image, path: str | Path) -> None:
    """Write and fully decode a bounded repeated-image MP4 before inference."""
    import cv2

    rgb = np.asarray(prepare_image(image))
    frame = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"),
                             FPS, (frame.shape[1], frame.shape[0]))
    try:
        if not writer.isOpened():
            raise LiveError("MP4 encoder unavailable")
        for _ in range(FPS * DURATION):
            writer.write(frame)
    finally:
        writer.release()
    capture = cv2.VideoCapture(str(path))
    try:
        if not capture.isOpened() or abs(capture.get(cv2.CAP_PROP_FPS) - FPS) > .1:
            raise LiveError("MP4 frame rate validation failed")
        count = 0
        while True:
            ok, decoded = capture.read()
            if not ok:
                break
            count += 1
            if count > FPS * DURATION or decoded.shape != frame.shape:
                raise LiveError("MP4 dimensions or length changed")
            if np.abs(decoded.astype(float) - frame).mean() > 20:
                raise LiveError("MP4 pixel roundtrip failed")
        if count != FPS * DURATION:
            raise LiveError("MP4 frame count validation failed")
    finally:
        capture.release()


def validate_raw(value) -> np.ndarray:
    raw = np.asarray(value)
    if raw.shape != (VERTICES,) or raw.dtype.kind not in "fiu" or not np.isfinite(raw).all():
        raise LiveError("Expected finite raw fsaverage5 vector (20484,)")
    return raw.astype(np.float64, copy=True)


def _invoke(a: bytes, b: bytes):
    import modal

    token = os.environ["CORTEX_LIVE_TOKEN"]
    # Python cannot kill a blocked SDK thread. Keep admission closed until it
    # exits, so repeated caller timeouts cannot accumulate background submissions.
    if not _transport_slot.acquire(blocking=False):
        raise LiveError("Live transport busy; previous operation is still settling")
    deadline = time.monotonic() + WAIT_SECONDS
    done, expired = threading.Event(), threading.Event()
    outcome = {}

    def run():
        call = None
        try:
            function = modal.Function.from_name("cortex-live", "predict_pair_remote")
            call = function.spawn(a, b, token)
            remaining = deadline - time.monotonic()
            if expired.is_set() or remaining <= 0:
                raise TimeoutError("Submission exceeded deadline")
            outcome["result"] = call.get(timeout=remaining)
            if expired.is_set() or time.monotonic() >= deadline:
                raise TimeoutError("Result exceeded deadline")
        except (TimeoutError, modal.exception.TimeoutError) as exc:
            outcome["error"] = LiveError("Live inference timed out; cancellation unconfirmed")
            outcome["error"].__cause__ = exc
            if call is not None:
                try:
                    call.cancel()
                except Exception:
                    pass  # Preserve the original timeout, never transport details.
                else:
                    outcome["error"] = LiveError("Live inference timed out; cancellation requested")
                    outcome["error"].__cause__ = exc
        except Exception as exc:
            outcome["error"] = LiveError("Live transport failed; submission may be unresolved")
            outcome["error"].__cause__ = exc
        finally:
            _transport_slot.release()
            done.set()

    try:
        threading.Thread(target=run, name="cortex-live-rpc", daemon=True).start()
    except Exception:
        _transport_slot.release()
        raise
    if not done.wait(max(0, deadline - time.monotonic())):
        expired.set()
        done.wait(CANCEL_SECONDS)
        raise LiveError("Live inference timed out; cancellation unconfirmed")
    if "error" in outcome:
        raise outcome["error"]
    return outcome["result"]


def predict_pair(image_a: Image.Image, image_b: Image.Image) -> tuple[np.ndarray, np.ndarray]:
    """Return raw LH-then-RH arrays; never normalize or silently substitute mocks.

    The API caller must separately obtain per-request consent and offload this
    blocking function from its async event loop.
    """
    require_live()
    for key in ("MODAL_TOKEN_ID", "MODAL_TOKEN_SECRET", "CORTEX_LIVE_TOKEN"):
        if not os.getenv(key):
            raise LiveError(f"Missing live credential: {key}")
    if len(os.environ["CORTEX_LIVE_TOKEN"]) < 32:
        raise LiveError("Live shared credential must contain at least 32 characters")
    if not _slot.acquire(blocking=False):
        raise LiveError("Live inference busy")
    try:
        result = _invoke(encode_image(image_a), encode_image(image_b))
        if not isinstance(result, (tuple, list)) or len(result) != 2:
            raise LiveError("Invalid live pair response")
        return validate_raw(result[0]), validate_raw(result[1])
    finally:
        _slot.release()
