"""Exercise calibration on controlled fixtures, never touching the real channel file."""
import json
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from scripts import train_channel as channel


@pytest.fixture
def tiny_data(tmp_path, monkeypatch):
    root = tmp_path / "channel"
    root.mkdir()
    (root / "models").mkdir()
    monkeypatch.setattr(channel, "ROOT", root)
    for n, name in enumerate(("one", "two", "three")):
        Image.new("RGB", (400, 225), (40+n, 30, 1)).save(root / f"{name}.png")
    Image.new("RGB", (400, 225), (40, 30, 1)).save(root / "copy.png", compress_level=1)

    def fake_review(a, b, *, use_channel):
        assert not use_channel
        return SimpleNamespace(metrics=[SimpleNamespace(a=80, b=20)] * 4)

    monkeypatch.setattr(channel, "review", fake_review)

    def write(rows):
        path = root / "pairs.csv"
        path.write_text("video_id,a,b,winner\n" + rows)
        return path
    return write


def test_pair_direction_and_grouping(tiny_data):
    videos = channel.read_pairs(tiny_data("x,one.png,two.png,B\nx,two.png,three.png,A"))
    assert len(videos) == 1
    assert videos["x"][0][:, 0].tolist() == [20, 80]
    assert videos["x"][1][:, 0].tolist() == [80, 20]
    with pytest.raises(ValueError, match="30 distinct"):
        channel.split(videos)


@pytest.mark.parametrize("row,issue", [
    ("x,one.png,two.png,TIE", "winner"),
    ("x,one.png,copy.png,A", "identical"),
    ("x,one.png,two.png,A\nx,two.png,copy.png,A", "duplicate"),
    ("x,one.png,two.png,A\ny,copy.png,three.png,B", "across videos"),
    ("x,../outside.png,two.png,A", "inside the project"),
])
def test_invalid_training_rows(row, issue, tiny_data, tmp_path):
    (tmp_path / "outside.png").touch()
    with pytest.raises(ValueError, match=issue):
        channel.read_pairs(tiny_data(row))


def test_accuracy_respects_format_cost_and_abstentions():
    pair = np.array([[80, 80, 80, 80, 0], [75, 75, 75, 75, 0]])
    tie = pair.copy()
    tie[0, 4] = 2
    poor = pair.copy()
    poor[:, :4] -= 55
    assert channel.accuracy([[pair], [tie, poor]], channel.DEFAULT) == .5


def test_holdout_and_explicit_promotion(monkeypatch, tiny_data):
    pair = np.array([[95, 15, 65, 40, 0], [30, 90, 65, 40, 0]])
    videos = {str(i): [pair.copy()] for i in range(30)}
    train, test = channel.split(videos)
    assert len(train) == 20 and len(test) == 10
    assert not set(map(id, train)) & set(map(id, test))
    assert list(map(id, test)) == list(map(id, channel.split(dict(reversed(videos.items())))[1]))
    monkeypatch.setattr(channel, "read_pairs", lambda path: videos)
    target = channel.ROOT / "models/channel.json"
    metrics = channel.train(None)
    assert metrics["candidate_accuracy"] > metrics["default_accuracy"]
    assert not target.exists()
    channel.train(None, install=True)
    assert json.loads(target.read_text()) == metrics
    assert sum(metrics["weights"]) == pytest.approx(1)
    assert min(metrics["weights"]) >= 0

    # Reverse only held-out outcomes. Training is unchanged and promotion must fail.
    for group in test:
        group[0] = group[0][::-1]
    assert channel.train(None)["weights"] == metrics["weights"]
    with pytest.raises(ValueError, match="did not beat"):
        channel.train(None, install=True)
    assert json.loads(target.read_text()) == metrics
