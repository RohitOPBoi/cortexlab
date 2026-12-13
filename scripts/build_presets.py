"""Generate JSON fixtures without depending on any artwork or inference service."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.core import PRESET_COLORS, preset
from backend.models import CompareResponse

def main():
    for name in PRESET_COLORS:
        path = ROOT / "frontend/public/presets" / name / "comparison.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(preset(name).model_dump_json() + "\n", encoding="utf-8")
    (ROOT / "contracts/comparison.schema.json").write_text(json.dumps(CompareResponse.model_json_schema(), indent=2)+"\n", encoding="utf-8")

if __name__ == "__main__":
    main()
