"""Feed-size feature extraction for the local thumbnail reviewer."""
from functools import lru_cache
from hashlib import file_digest
import logging
from threading import Lock

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image
from tokenizers import Tokenizer

from .science import ROOT

logger = logging.getLogger(__name__)
MODELS = ROOT / "models"
LOCK = Lock()
CHECKSUMS = {
    "clip-vision.onnx": "fd6e1402a588279d1723c7534d4bcba5bc0b14b47dfab0e46f8c47b8270d7d40",
    "clip-text.onnx": "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
    "clip-tokenizer.json": "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd",
    "laion-b32.npy": "b7ce24c7f2ee38a59a58b16b968b3e7eac4a52c77d2cdb526aeeb8a73ae03760",
}


def verified(name):
    path = MODELS / name
    with path.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != CHECKSUMS[name]:
            raise ValueError(f"Model file verification failed for {name}")
    return path


def new_session(vision=True, profile=False):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    options.enable_mem_pattern = False
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.log_severity_level = 3
    if profile:
        path = ROOT / ".cache/profiling"
        path.mkdir(exist_ok=True, parents=True)
        options.enable_profiling = True
        options.profile_file_prefix = str(path / "clip")
    providers = ["CPUExecutionProvider"]
    # Quantized clip-text.onnx is faster on CPU (fewer cross-EP partitions).
    want_dml = vision and "DmlExecutionProvider" in ort.get_available_providers()
    if want_dml:
        providers.insert(0, "DmlExecutionProvider")
    created = ort.InferenceSession(str(verified("clip-vision.onnx" if vision else "clip-text.onnx")),
                                   options, providers=providers)
    if want_dml and "DmlExecutionProvider" not in created.get_providers():
        logger.warning("CLIP vision fell back to CPU despite DirectML availability: %s",
                       created.get_providers())
    return created


@lru_cache(maxsize=1)
def models():
    tokenizer = Tokenizer.from_file(str(verified("clip-tokenizer.json")))
    tokenizer.enable_truncation(77)
    head = np.load(verified("laion-b32.npy"), allow_pickle=False)
    return new_session(), new_session(False), tokenizer, head


def embed_image(model, image):
    # Keep wide text and subjects at both edges instead of center-cropping them.
    pixels = np.array(image.resize((224, 224), Image.Resampling.BICUBIC), dtype=np.float32) / 255
    pixels -= [0.48145466, 0.4578275, 0.40821073]
    pixels /= [0.26862954, 0.26130258, 0.27577711]
    embedding = model.run(["image_embeds"], {"pixel_values": pixels.transpose(2, 0, 1)[None].copy()})[0][0]
    return embedding / max(np.linalg.norm(embedding), 1e-9)


def embed_text(model, tokenizer, title):
    ids = np.asarray([tokenizer.encode(title).ids], dtype=np.int64)
    embedding = model.run(["text_embeds"], {"input_ids": ids})[0][0]
    return embedding / max(np.linalg.norm(embedding), 1e-9)


def feed_features(image):
    """Measure contrast, focus and retained structure on a 160 by 90 feed tile."""
    gray = np.array(image.convert("L").resize((160, 90), Image.Resampling.LANCZOS), np.float32) / 255
    broad = cv2.GaussianBlur(gray, (0, 0), 3)
    edges = np.abs(gray - broad)
    sharp = np.abs(cv2.Laplacian(gray, cv2.CV_32F))
    blocks = edges.reshape(6, 15, 10, 16).mean(axis=(1, 3))
    # Fraction of detail in the most active 20% of patches.
    focus = np.sort(blocks.ravel())[-12:].sum() / (blocks.sum() + 1e-6)
    contrast = np.percentile(gray, 95) - np.percentile(gray, 5)
    return np.array([gray.std(), contrast, edges.mean(), np.percentile(edges, 95),
                     np.percentile(sharp, 95), sharp.mean(), focus,
                     sharp.mean() / (edges.mean() + 0.005)], dtype=float)
