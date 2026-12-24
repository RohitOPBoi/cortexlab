"""Local image measurements. These never feed the cortical simulation."""
from functools import lru_cache
from hashlib import sha256
import logging
from threading import Lock

import numpy as np
import onnxruntime as ort
from PIL import Image

from .models import ImageMetrics
from .science import ROOT

logger = logging.getLogger(__name__)
MODEL = ROOT / "models/squeezenet1.1-7.onnx"
CHECKSUM = "1eeff551a67ae8d565ca33b572fc4b66e3ef357b0eb2863bb9ff47a918cc4088"
# The DirectML provider allows one Run at a time per session.
_gpu_lock = Lock()


def image_metrics(image: Image.Image) -> ImageMetrics:
    """Mean luma, RMS contrast and fraction of adjacent luma steps above 10%."""
    gray = np.asarray(image.convert("L").resize((256, 256), Image.Resampling.BILINEAR),
                      dtype=np.float64) / 255
    edges = [np.mean(np.abs(np.diff(gray, axis=axis)) > 0.1) for axis in (0, 1)]
    return ImageMetrics(brightness=round(float(gray.mean()), 5),
                        contrast=round(float(gray.std()), 5),
                        edge_density=round(float(np.mean(edges)), 5))


def open_session(profile=False):
    if sha256(MODEL.read_bytes()).hexdigest() != CHECKSUM:
        raise ValueError("SqueezeNet checksum mismatch")
    options = ort.SessionOptions()
    options.enable_mem_pattern = False
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.intra_op_num_threads = 1
    if profile:
        folder = ROOT / ".cache" / "profiling"
        folder.mkdir(exist_ok=True, parents=True)
        options.enable_profiling = True
        options.profile_file_prefix = str(folder / "directml")
    providers = ["CPUExecutionProvider"]
    want_dml = "DmlExecutionProvider" in ort.get_available_providers()
    if want_dml:
        providers.insert(0, "DmlExecutionProvider")
    created = ort.InferenceSession(str(MODEL), options, providers=providers)
    if want_dml and "DmlExecutionProvider" not in created.get_providers():
        logger.warning("SqueezeNet fell back to CPU despite DirectML availability: %s",
                       created.get_providers())
    return created


session = lru_cache(maxsize=1)(open_session)


def _scores(model, image):
    data = np.asarray(image.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR),
                      dtype=np.float32) / 255
    data -= [0.485, 0.456, 0.406]
    data /= [0.229, 0.224, 0.225]
    values = data.transpose(2, 0, 1)[None].copy()
    return model.run(None, {model.get_inputs()[0].name: values})[0].flatten().astype(float)


def visual_similarity(a, b, *, model=None):
    """Cosine of SqueezeNet's nonnegative ImageNet scores, not a probability."""
    with _gpu_lock:
        if model is None:
            model = session()
        left, right = _scores(model, a), _scores(model, b)
    norm = np.linalg.norm(left) * np.linalg.norm(right)
    if not np.isfinite(norm) or norm == 0:
        return None
    return round(float(np.clip(left @ right / norm, 0, 1)), 4)
