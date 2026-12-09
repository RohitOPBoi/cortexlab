"""Private optional Modal definition. No deploy/run/local entrypoint is provided."""
from __future__ import annotations

import hmac
import os
import re
import tempfile
from pathlib import Path

import numpy as np

from backend.live import DURATION, LiveError, decode_image, image_to_video, require_live, validate_raw

UPSTREAM_REVISION = "af58661791a351a448a489042a28f6c37e1c14b7"
WORKER_OPTIONS = dict(gpu="T4", timeout=180, startup_timeout=180,
                      min_containers=0, buffer_containers=0, max_containers=1,
                      scaledown_window=2, retries=0)


def predict_image(image, model):
    # predict(events=...) is the supported API. Avoid get_events_dataframe:
    # it unconditionally extracts audio and transcribes even a silent video.
    import pandas as pd
    from neuralset.events.utils import standardize_events

    clip_duration = model.data.video_feature.clip_duration
    if not 0 < float(clip_duration) <= DURATION or not 0 < float(model.data.TR) <= DURATION:
        raise LiveError("Checkpoint temporal configuration is incompatible")
    with tempfile.TemporaryDirectory(prefix="cortex-live-") as folder:
        path = Path(folder) / "stimulus.mp4"
        image_to_video(image, path)
        events = standardize_events(pd.DataFrame([dict(
            type="Video", filepath=str(path), start=0., duration=float(DURATION),
            timeline="default", subject="default")]))
        predictions, segments = model.predict(events=events, verbose=False)
        values = np.asarray(predictions)
        if (values.ndim != 2 or values.shape[1] != 20484 or not 0 < len(values) <= 256
                or len(segments) != len(values) or values.dtype.kind not in "fiu"
                or not np.isfinite(values).all()):
            raise LiveError("Invalid per-segment model output")
        return validate_raw(values.mean(axis=0, dtype=np.float64))


def _load_model(cache_folder: str):
    revision = os.getenv("TRIBE_CHECKPOINT_REVISION", "")
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise LiveError("An audited immutable checkpoint revision is required")
    from huggingface_hub import snapshot_download
    from tribev2 import TribeModel
    checkpoint = snapshot_download("facebook/tribev2", revision=revision,
                                   allow_patterns=["config.yaml", "best.ckpt"])
    return TribeModel.from_pretrained(checkpoint, device="cuda", cluster="local",
                                     cache_folder=cache_folder,
                                     config_update={"data.image_feature.infra.folder": cache_folder})


def predict_pair_remote(image_a: bytes, image_b: bytes, token: str):
    require_live()
    expected = os.getenv("CORTEX_LIVE_TOKEN", "")
    if len(expected) < 32 or not isinstance(token, str) or not hmac.compare_digest(token, expected):
        raise LiveError("Unauthorized live invocation")
    a, b = decode_image(image_a), decode_image(image_b)
    with tempfile.TemporaryDirectory(prefix="cortex-features-") as cache_folder:
        model = _load_model(cache_folder)
        # Sequential: upstream model and extractor caches are not thread safe.
        return predict_image(a, model), predict_image(b, model)


app = None
if os.getenv("CORTEX_DEFINE_MODAL_APP", "false").lower() == "true":
    require_live()
    import modal

    app = modal.App("cortex-live")
    image = (modal.Image.debian_slim(python_version="3.12")
             .apt_install("git", "ffmpeg", "libgl1", "libglib2.0-0")
             .pip_install("numpy==2.2.6", "Pillow==12.2.0", "opencv-python-headless==4.12.0.88",
                          f"git+https://github.com/facebookresearch/tribev2.git@{UPSTREAM_REVISION}")
             .add_local_python_source("backend"))
    predict_pair_remote = app.function(
        image=image, secrets=[modal.Secret.from_name("cortex-live-runtime")],
        **WORKER_OPTIONS)(predict_pair_remote)
