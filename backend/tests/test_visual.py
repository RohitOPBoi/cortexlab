from PIL import Image
import numpy as np
from backend.visual import image_metrics, visual_similarity


def test_flat_and_patterned_images():
    black = Image.new("RGB", (256, 256))
    assert image_metrics(black).model_dump() == dict(brightness=0, contrast=0, edge_density=0)
    stripes = Image.fromarray(np.tile(np.array([0, 255], dtype=np.uint8), (256, 128))).convert("RGB")
    assert image_metrics(stripes).model_dump() == dict(brightness=0.5, contrast=0.5, edge_density=0.5)
    assert visual_similarity(stripes, stripes) == 1
    assert visual_similarity(black, stripes) == visual_similarity(stripes, black) < 1


def test_image_answer_uses_actual_scores():
    from backend.core import preset
    from backend.interpreter import offline_interpret
    result = preset("landing")
    answer = offline_interpret(result, "Compare image measurements")
    assert answer["intent"] == "image_measurements"
    assert f"{result.visual_similarity:.1%}" in answer["answer"]
    assert f"{result.design_b.image_metrics.contrast:.1%}" in answer["answer"]
