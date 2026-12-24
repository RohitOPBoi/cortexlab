"""Calibrate the four thumbnail weights using completed two-arm tests.

Run from the project root after loading scripts/environment.ps1:
    & $env:CORTEX_PYTHON scripts/train_channel.py .cache/channel/pairs.csv
    & $env:CORTEX_PYTHON scripts/train_channel.py .cache/channel/pairs.csv --install

CSV header: video_id,a,b,winner. Example row: v42,42/red.png,42/blue.png,B
Paths are relative to the CSV. Use at least 30 different videos. Include only
decisive, controlled A/B results for the same video, title and audience.
Keep the test metric consistent across all rows. Do not use raw views or
the studio's own picks as labels. The optional title weight stays fixed.

A deterministic, video-level holdout is used once for the promotion decision.
Accuracy counts abstentions as misses and gives each video equal weight.
Repeated tuning on the same holdout invalidates the independent comparison.
"""
import argparse
import csv
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.images import MAX_BYTES, decode_image
from backend.thumbnails import DEFAULT, format_penalty, review, score_weights


def local_file(path):
    if not path.absolute().is_relative_to(ROOT):
        raise ValueError("Training inputs must be files inside the project")
    path = path.resolve(strict=True)
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise ValueError("Training inputs must be files inside the project")
    return path


def read_pairs(path):
    path = local_file(path)
    videos = {}
    seen = set()
    owners = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source)
        if next(rows, []) != ["video_id", "a", "b", "winner"]:
            raise ValueError("Expected CSV header video_id,a,b,winner")
        for line, row in enumerate(rows, 2):
            if len(row) != 4 or not all(field.strip() for field in row):
                raise ValueError(f"Row {line} needs four nonempty fields")
            video, left, right, winner = (field.strip() for field in row)
            if winner.upper() not in ("A", "B"):
                raise ValueError(f"Row {line} needs a winner of A or B")
            images, digests = [], []
            for name in (left, right):
                with local_file(path.parent / name).open("rb") as handle:
                    image = decode_image(handle.read(MAX_BYTES + 1))
                # Compare decoded pixels so renaming or changing metadata cannot leak a pair.
                digest = (image.size, sha256(image.tobytes()).digest())
                if owners.setdefault(digest, video) != video:
                    raise ValueError(f"Row {line} reuses an image across videos")
                digests.append(digest)
                images.append(image)
            pair = frozenset(digests)
            if len(pair) != 2 or pair in seen:
                raise ValueError(f"Row {line} contains an identical or duplicate pair")
            seen.add(pair)
            result = review(*images, use_channel=False)
            scores = np.array([[metric.a, metric.b] for metric in result.metrics]).T
            penalties = [format_penalty(im) for im in images]
            # Column 5 stores the fixed cost. Arrange each pair winner first.
            points = np.column_stack((scores, penalties))
            videos.setdefault(video, []).append(points if winner.upper() == "A" else points[::-1])
    return videos


def split(videos):
    if len(videos) < 30:
        raise ValueError("At least 30 distinct videos are required for a held-out comparison")
    ids = sorted(videos, key=lambda video: sha256(video.encode()).digest())
    n = max(10, len(ids) // 4)
    return [videos[v] for v in ids[n:]], [videos[v] for v in ids[:n]]


def fit(groups):
    """Fit pairwise logistic loss with a quadratic pull toward the default."""
    pairs = np.concatenate(groups)
    mass = np.concatenate([np.full(len(g), 1 / (len(g) * len(groups))) for g in groups])
    diff = (pairs[:, 0] - pairs[:, 1]) / 20
    x, cost = diff[:, :4], diff[:, 4]
    weights = DEFAULT.copy()
    # A global curvature bound gives a stable gradient step for this convex loss.
    step = 1 / (.25 * np.sum(mass * np.sum(x*x, axis=1)) + .5)
    for _ in range(500):
        misses = 1 / (1 + np.exp(x @ weights - cost))
        gradient = .5 * (weights - DEFAULT) - x.T @ (mass * misses)
        candidate = weights - step * gradient
        # Euclidean projection onto the nonnegative unit simplex.
        offsets = (np.cumsum(np.sort(candidate)[::-1]) - 1) / np.arange(1, 5)
        weights = np.maximum(candidate - offsets.max(), 0)
    return score_weights(False, weights)


def accuracy(groups, weights):
    per_video = []
    for video in groups:
        rows = np.asarray(video)
        scores = np.clip(np.rint(rows[:, :, :4] @ weights) - rows[:, :, 4], 0, 100)
        per_video.append(np.mean((scores[:, 0] >= 30) & (scores[:, 0] - scores[:, 1] >= 4)))
    return float(np.mean(per_video))


def train(path, install=False):
    train_groups, validation = split(read_pairs(path))
    weights = fit(train_groups)
    baseline = accuracy(validation, DEFAULT)
    candidate = accuracy(validation, weights)
    result = dict(weights=weights.tolist(), training_videos=len(train_groups),
                  held_out_videos=len(validation), default_accuracy=baseline,
                  candidate_accuracy=candidate)
    if install:
        if candidate <= baseline:
            raise ValueError(f"Not installed. Candidate {candidate:.2%} did not beat default {baseline:.2%}")
        destination = ROOT / "models/channel.json"
        if not destination.resolve().is_relative_to(ROOT):
            raise ValueError("Model destination must be inside the project")
        with NamedTemporaryFile(mode="w", dir=destination.parent, delete=False) as f:
            json.dump(result, f, indent=2)
            f.write("\n")
        Path(f.name).replace(destination)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--install", action="store_true", help="Replace models/channel.json only on improvement")
    args = parser.parse_args()
    try:
        print(json.dumps(train(args.csv, args.install), indent=2))
    except (OSError, csv.Error, ValueError) as error:
        parser.error(str(error))
