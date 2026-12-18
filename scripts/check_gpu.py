"""Assert actual inference-node placement, not just adapter availability."""
import json
from pathlib import Path
import sys

import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.visual import open_session, visual_similarity
from backend.images import decode_image

available = ort.get_available_providers()
model = open_session(profile=True)
folder = ROOT / "frontend/public/presets/portrait"
a, b = [decode_image((folder / name).read_bytes()) for name in ["a.png", "b.png"]]
score = visual_similarity(a, b, model=model)
profile = json.loads(Path(model.end_profiling()).read_text())
nodes = [e["args"]["provider"] for e in profile if e.get("cat") == "Node" and "provider" in e["args"]]
evidence = dict(model="SqueezeNet 1.1", available_providers=available,
                similarity=score, execution_nodes=nodes)
from collections import Counter
from backend.thumbnail_features import new_session, embed_image

vision = new_session(profile=True)
embedding = embed_image(vision, a)
events = json.loads(Path(vision.end_profiling()).read_text())
counts = Counter(e["args"]["provider"] for e in events if e.get("cat") == "Node" and "provider" in e["args"])
if not counts["DmlExecutionProvider"] or embedding.shape != (512,):
    raise RuntimeError("CLIP image encoder did not execute on DirectML")
evidence["clip_vision_nodes"] = dict(counts)
evidence["clip_text_provider"] = new_session(vision=False).get_providers()[0]
print(evidence)
if not nodes or set(nodes) != {"DmlExecutionProvider"} or not 0 < score < 1:
    raise RuntimeError("Expected DirectML image inference on the local GPU")
(ROOT / "docs/audit").mkdir(exist_ok=True, parents=True)
(ROOT / "docs/audit/inference.json").write_text(json.dumps(evidence, indent=2)+"\n")
