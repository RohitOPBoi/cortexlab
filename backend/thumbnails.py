"""Thumbnail test recommendations independent of the cortical simulation."""
from functools import lru_cache
import json
import numpy as np
from PIL import Image

from .models import ThumbnailReview
from .thumbnail_features import LOCK, MODELS, embed_image, embed_text, feed_features, models
from .visual import session

LABELS = ("Visual appeal", "Small-screen clarity", "Focal hierarchy", "Contrast", "Title fit")
DEFAULT = np.array([.31, .31, .21, .17])
TIPS = (
    "Try a cleaner background and a more deliberate crop around the subject.",
    "Use thicker lettering and sharper subject edges. Check at 160 × 90 pixels.",
    "Let one subject dominate. Remove a competing badge or secondary focal point.",
    "Separate the subject from its background with light or dark space.",
    "Show the subject promised by the title. Avoid repeating the whole title on the image.",
)


@lru_cache(maxsize=1)
def clarity_model():
    return json.loads((MODELS / "clarity.json").read_text())


@lru_cache(maxsize=1)
def warmup_models():
    with LOCK:
        vision, text, tokenizer, _ = models()
        embed_image(vision, Image.new("RGB", (224, 224)))
        embed_text(text, tokenizer, "video thumbnail")
        clarity_model()
        squeeze = session()
        return {
            "provider": vision.get_providers()[0],
            "providers": {
                "squeezenet": squeeze.get_providers()[0],
                "clip_vision": vision.get_providers()[0],
                "clip_text": text.get_providers()[0],
            },
            "ready": True,
        }


def features(image, embedding, head, title):
    raw = feed_features(image)
    model = clarity_model()
    margin = raw @ model["weights"] + model["bias"]
    quality = 1 / (1 + np.exp(-np.clip(margin / 2, -20, 20)))
    detail = np.clip(raw[3] / .31, 0, 1) * np.clip(1.9 - raw[7] * .55, 0, 1)
    clarity = .65 * quality + .35 * detail
    contrast = np.clip(raw[1] / .82, 0, 1)
    hierarchy = np.clip((raw[6] - .2) / .44, 0, 1) * min(1, raw[2] / .025)
    aesthetic = (float(embedding @ head[:-1] + head[-1]) - 2.4) / 5
    signals = [aesthetic, clarity, hierarchy, contrast]
    if title is not None:
        signals.append((float(embedding @ title) - .12) / .22)
    return np.rint(100 * np.clip(signals, 0, 1)).astype(int)


def score_weights(with_title, channel=None):
    base = DEFAULT if channel is None else np.asarray(channel, dtype=float)
    if base.shape != (4,) or not np.isfinite(base).all() or min(base) < 0 or not np.isclose(base.sum(), 1):
        raise ValueError("Invalid channel weights")
    return np.r_[base * .65, .35] if with_title else base


def format_penalty(image):
    aspect = image.width / image.height
    crop = min(aspect / (16/9), (16/9) / aspect)
    return min(18, round((1 - crop) * 24)) + 12 * int(image.width < 320 or image.height < 180)


def review(a, b, video_title="", *, use_channel=True):
    with LOCK:
        vision, text, tokenizer, head = models()
        query = embed_text(text, tokenizer, video_title) if video_title else None
        left, right = [features(image, embed_image(vision, image), head, query) for image in (a, b)]

    channel_file = MODELS / "channel.json"
    trained = use_channel and channel_file.is_file()
    weights = score_weights(bool(video_title), json.loads(channel_file.read_text())["weights"] if trained else None)
    penalties = []
    tips = []
    for label, image in zip("AB", (a, b)):
        ratio = image.width / image.height
        crop = min(ratio / (16/9), (16/9) / ratio)
        if crop < .9:
            tips.append(f"Reframe {label} to 16:9. A centered fill would lose about {1-crop:.0%} of its area.")
        if image.width < 320 or image.height < 180:
            tips.append(f"Replace {label} with a larger source before publication.")
        penalties.append(format_penalty(image))
    totals = [int(np.clip(round(row @ weights) - penalty, 0, 100))
              for row, penalty in zip((left, right), penalties)]
    gap = totals[0] - totals[1]
    pick = "TIE" if abs(gap) < 4 or max(totals) < 30 else "A" if gap > 0 else "B"
    impact = (left - right) * weights
    order = np.argsort(-abs(impact))
    reasons = []
    for idx in order:
        if abs(impact[idx]) >= 1:
            better = "A" if impact[idx] > 0 else "B"
            reasons.append(f"{better} leads on {LABELS[idx].lower()} by {abs(left[idx]-right[idx])} points.")
    if penalties[0] != penalties[1]:
        reasons.insert(0, f"Format and resolution cost A {penalties[0]} points and B {penalties[1]}.")
    if not reasons:
        reasons.append("The two previews have similar visual scores.")
    if pick == "TIE":
        summary = ("Both previews need work before testing." if max(totals) < 30 else
                   "The scores are within three points. Test both with the same title.")
    else:
        leads = [LABELS[i].lower() for i in order if impact[i] * (1 if pick == "A" else -1) >= 1]
        summary = (f"{pick} has the edge on " + " and ".join(leads[:2]) + ".") if leads else f"{pick} fits the video frame better."
    weaker = right if gap > 0 else left if gap < 0 else np.minimum(left, right)
    tips.extend(TIPS[i] for i in np.argsort(weaker)[:2] if weaker[i] < 75)
    tips.append("Keep the title fixed and compare both versions with your audience before settling on a winner.")
    return ThumbnailReview(pick=pick, model="CLIP B/32 · LAION · Feed clarity" + (" · Channel weights" if trained else ""),
        video_title=video_title, summary=summary, reasons=reasons, suggestions=tips,
        score_a=totals[0], score_b=totals[1],
        metrics=[dict(label=label, a=int(x), b=int(y)) for label, x, y in zip(LABELS, left, right)])
