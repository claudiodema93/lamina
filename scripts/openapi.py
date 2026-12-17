"""Write openapi.json, the API the page's client is written against, from the app's own routes and models
(lamina/web/schema.py). Run after changing either:   uv run python scripts/openapi.py
tests/test_api_schema.py fails while the file in the repo differs from what this writes."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "openapi.json"


def document() -> str:
    sys.path.insert(0, str(ROOT))
    from lamina.web.app import app
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(document(), encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT)}")
